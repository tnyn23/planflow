Option Explicit

Dim fso, scriptDir, repoRoot, psScript, shell, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
repoRoot = fso.GetParentFolderName(scriptDir)
psScript = fso.BuildPath(scriptDir, "launch-planflow.ps1")

Set shell = CreateObject("WScript.Shell")
cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & psScript & """"
shell.CurrentDirectory = repoRoot
shell.Run cmd, 0, False
