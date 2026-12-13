// Pick light, dark or OLED before anything is drawn, so a dark page never flashes white. "system" follows your OS setting.
(function(){let t='system';try{t=localStorage.getItem('theme')||'system'}catch{}
  const dark=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme=t==='oled'?'oled':dark?'dark':'light'})();
