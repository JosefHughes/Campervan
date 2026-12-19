// Each place type's 24 px line glyph, for map pins (js/map.js) and list tiles (typeIcon in app.js). Loaded with the screens that show them, not on the first screen.
Object.entries({
  camp: 'M2.5 20h19M12 4 3.5 20M12 4l8.5 16M12 12.5 9 20m3-7.5 3 7.5',
  mh: 'M3 16.5V8a2 2 0 0 1 2-2h10.5l5 5.5v5h-2M3 16.5h3m5 0h4M3 11h17.5M8.5 6v5M7 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  mine: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  dump: 'M12 3v8m-3.5-3.5L12 11l3.5-3.5M4 14h16l-1.5 6.5h-13z',
  water: 'M12 3.2s6 6.8 6 11a6 6 0 0 1-12 0c0-4.2 6-11 6-11z',
  wc: 'M7 5.5a1.5 1.5 0 1 0 0 .01M17 5.5a1.5 1.5 0 1 0 0 .01M5 9h4l.5 6H8.5v5h-3v-5H4.5zM15 9h4l2 7h-2.5v4h-3v-4H13z',
  fuel: 'M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6M7.5 8h4',
  ev: 'M13 2.5 5 13.5h6l-1 8 8-11h-6z',
  lpg: 'M8 9a4 4 0 0 1 8 0v10a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 19zM10 3.5h4M12 3.5V5M8 12h8',
  view: 'M2.5 19.5l6.5-10 4 6 2.5-3.5 6 7.5zM16.5 5.5a1.5 1.5 0 1 0 0 .01',
  sauna: 'M8 3c-1.5 2 1.5 3.5 0 6M12 3c-1.5 2 1.5 3.5 0 6M16 3c-1.5 2 1.5 3.5 0 6M3.5 13h17M3.5 17h17M5 13v8m14-8v8',
  laundry: 'M4 3.5h16v17H4zM4 8h16M7 5.8h.01M10 5.8h.01M12 11a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
  rest: 'M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z'
}).forEach(([t, d]) => { window.StillContent.TYPES[t].icon = d; });
