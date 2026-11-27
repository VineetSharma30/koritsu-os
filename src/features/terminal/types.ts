export interface TerminalLine {
  command: string
  text: string
  error: boolean
}
export interface TerminalSession {
  lines: TerminalLine[]
  hiddenLines: number
  input: string
}
