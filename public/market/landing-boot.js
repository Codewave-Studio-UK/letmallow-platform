{
  const view = new URLSearchParams(location.search).get('view');
  if (!view || view === 'home') {
    document.getElementById('content').append(document.getElementById('landing-content').content.cloneNode(true));
  }
}
