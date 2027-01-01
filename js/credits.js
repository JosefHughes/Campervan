'use strict';
// legal.html#photos: who took each photo in the app, its licence and where it is from (data/photos.json, written by tools/photos.py).
fetch('data/photos.json').then(r => r.json()).then(all => {
  const link = (text, href) => { const a = document.createElement('a'); a.textContent = text; a.href = href; return a; };
  document.getElementById('photoList').append(...Object.values(all).sort((a, b) => a[3].localeCompare(b[3])).map(([by, licence, url, file]) => {
    const li = document.createElement('li');
    li.append(link(file.replace(/^File:|\.\w+$/g, ''), 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(file.replace(/ /g, '_'))), ` by ${by}, `, url ? link(licence, url) : licence);
    return li;
  }));
  if (location.hash === '#photos') document.getElementById('photos').scrollIntoView();
});
