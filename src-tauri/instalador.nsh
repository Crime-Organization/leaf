; O Windows guarda os desenhos dos arquivos e não percebe sozinho que o programa trocou de ícone: este aviso o faz ler de novo.
!macro NSIS_HOOK_POSTINSTALL
  ; SHCNE_ASSOCCHANGED (mudaram os tipos de arquivo), SHCNF_FLUSH (avisar já)
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)'
!macroend
