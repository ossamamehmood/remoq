Target amd64-unicode
RequestExecutionLevel user
ManifestDPIAware true
Name "Remoq"
OutFile "../dist/Remoq-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Remoq"
SetCompressor /SOLID lzma
!include FileFunc.nsh
!define ARP "Software\Microsoft\Windows\CurrentVersion\Uninstall\Remoq"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
AutoCloseWindow true
!macro closeSetup
  FindWindow $3 "Remoq" "Remoq"
  StrCmp $3 0 +3
  SendMessage $3 16 0 0 /TIMEOUT=2000
  Sleep 500
  FindWindow $3 "Remoq" "Remoq"
  StrCmp $3 0 +4
  MessageBox MB_OK "Close all Remoq windows and try again." /SD IDOK
  SetErrorLevel 1
  Abort
!macroend
Section
  !insertmacro closeSetup
  SetOutPath "$INSTDIR"
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors normal
  Sleep 1300
normal:
  Delete "$INSTDIR\remoq.previous"
  IfFileExists "$INSTDIR\remoq.exe" 0 next
  ClearErrors
  Rename "$INSTDIR\remoq.exe" "$INSTDIR\remoq.previous"
  IfErrors failed
next:
  SetOverwrite try
  ClearErrors
  File "../dist/remoq.exe"
  File "../dist/desktop.exe"
  File "../dist/panel.html"
  File "../dist/reviewed-host.mjs"
  IfErrors failed
  Delete "$INSTDIR\remoq.previous"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Remoq.lnk" "$INSTDIR\desktop.exe"
  CreateShortcut "$DESKTOP\Remoq.lnk" "$INSTDIR\desktop.exe"
  WriteRegStr HKCU "${ARP}" "DisplayName" "Remoq"
  WriteRegStr HKCU "${ARP}" "DisplayVersion" "1.10.0"
  WriteRegStr HKCU "${ARP}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  IfSilent silent launch
silent:
  ClearErrors
  ${GetOptions} $0 "/UPDATE" $1
  IfErrors done
launch:
  Exec '"$INSTDIR\desktop.exe"'
  Goto done
failed:
  IfFileExists "$INSTDIR\remoq.exe" +2
  Rename "$INSTDIR\remoq.previous" "$INSTDIR\remoq.exe"
  SetErrorLevel 1
  MessageBox MB_OK "Close Remoq and your MCP client, then try installation again." /SD IDOK
  Abort
done:
SectionEnd
Section "Uninstall"
  !insertmacro closeSetup
  ClearErrors
  Delete "$INSTDIR\remoq.exe"
  IfErrors 0 +4
  MessageBox MB_OK "Stop the MCP server in your client and try again." /SD IDOK
  SetErrorLevel 1
  Abort
  Delete "$SMPROGRAMS\Remoq.lnk"
  Delete "$DESKTOP\Remoq.lnk"
  Delete "$INSTDIR\panel.html"
  Delete "$INSTDIR\reviewed-host.mjs"
  Delete "$INSTDIR\desktop.exe"
  Delete "$INSTDIR\remoq.previous"
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${ARP}"
  RMDir "$INSTDIR"
SectionEnd
