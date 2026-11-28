(function () {
  var root = document.documentElement
  // Lets CSS collapse the mobile nav only when JavaScript can reopen it.
  root.classList.add('js')
  var theme = 'light'
  try {
    var stored = localStorage.getItem('hsb-theme')
    if (stored === 'light' || stored === 'dark') {
      theme = stored
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark'
    }
  } catch {
    /* storage blocked: fall back to light */
  }
  root.dataset.theme = theme
})()
