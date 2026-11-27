import {themes,updateWorkspace} from './model.js'
import {wallpapers,selectWallpaper,setMatching,setMotion} from './appearance.js'

const accountKey='koritsu.local-account.v1',sessionKey='koritsu.login.v1'
export const loginStyles={orbital:'Clockwork Orbital',studio:'Studio Clock',horizon:'Wallpaper Horizon'}
export const settingValues={login:Object.keys(loginStyles),theme:themes.map(t=>t.id),wallpaper:wallpapers.map(w=>w.id),motion:['on','off'],match:['on','off'],name:[]}
const usernamePattern=/^[a-z][a-z0-9_-]{0,30}$/
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
const encode=s=>new TextEncoder().encode(s)
const account=()=>JSON.parse(localStorage.getItem(accountKey)||'null')
export const username=()=>account()?.username||''
export function profile(data){
  const user=username(),prefs=data.profile||{}
  return {username:user,name:prefs.displayName||user,style:Object.hasOwn(loginStyles,prefs.loginStyle)?prefs.loginStyle:'orbital'}
}
async function secret(password,salt){
  if(!globalThis.crypto?.subtle)throw Error('Open Koritsu on localhost or HTTPS to use desktop login.')
  const key=await crypto.subtle.importKey('raw',encode(password),'PBKDF2',false,['deriveBits'])
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode(salt),iterations:600000},key,256))
}
async function verifier(token){return hex(await crypto.subtle.digest('SHA-256',encode(token)))}
export async function createAccount(name,password){
  const user=name.trim().toLowerCase()
  if(!usernamePattern.test(user))throw Error('Start with a letter and use up to 31 letters, numbers, dashes or underscores.')
  if(password.length<8)throw Error('Choose a password with at least 8 characters.')
  const salt=hex(crypto.getRandomValues(new Uint8Array(16))),token=await secret(password,salt)
  const saved={username:user,salt,verifier:await verifier(token)}
  const write=()=>{
    if(account())throw Error('A local profile already exists. Sign in to continue.')
    localStorage.setItem(accountKey,JSON.stringify(saved));sessionStorage.setItem(sessionKey,token)
  }
  if(navigator.locks)await navigator.locks.request(accountKey,write);else write()
}
export async function authenticate(password,signIn=false){
  const saved=account()
  if(!saved)throw Error('Create your local profile first.')
  const token=await secret(password,saved.salt)
  if(await verifier(token)!==saved.verifier)throw Error('Incorrect password. Try again.')
  if(signIn)sessionStorage.setItem(sessionKey,token)
}
export async function signedIn(){
  const token=sessionStorage.getItem(sessionKey),saved=account()
  return !!(token&&saved&&await verifier(token)===saved.verifier)
}
export function endSession(){sessionStorage.removeItem(sessionKey)}
export function validateSetting(key,value){
  if(!Object.hasOwn(settingValues,key))throw Error('Use sudo settings with '+Object.keys(settingValues).map(k=>'-'+k).join(', ')+'.')
  if(key==='name'){
    if(!value.trim()||value.length>60)throw Error('Use a display name between 1 and 60 characters.')
  }else if(!settingValues[key].includes(value))throw Error('Choose '+settingValues[key].join(', ')+'.')
}
export async function applySetting(key,value,generation){
  validateSetting(key,value)
  if(key==='login'||key==='name'||key==='theme'){
    await updateWorkspace(generation,w=>{
      if(key==='theme')w.theme=value
      else{w.profile??={};w.profile[key==='name'?'displayName':'loginStyle']=value.trim()}
    })
    if(key==='theme')setMatching(false)
  }else if(key==='wallpaper')selectWallpaper(value)
  else if(key==='motion')setMotion(value==='on')
  else setMatching(value==='on')
}
