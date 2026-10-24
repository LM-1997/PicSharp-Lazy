!macro NSIS_HOOK_PREINSTALL
  ; Kill leftover app and sidecar processes so their files can be overwritten.
  ; The stock template only handles the main binary; an orphaned
  ; picsharp-sidecar.exe keeps its file locked and aborts the install.
  nsExec::Exec 'taskkill /F /IM PicSharp.exe /T'
  nsExec::Exec 'taskkill /F /IM picsharp-sidecar.exe /T'
  Sleep 500
!macroend
