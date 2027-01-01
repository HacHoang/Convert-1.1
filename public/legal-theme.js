try {
  const theme = localStorage.getItem('hermes.webTheme');
  if (theme === 'light' || theme === 'dark' || theme === 'sepia') document.documentElement.dataset.theme = theme;
} catch { /* Public pages remain readable without storage access. */ }
