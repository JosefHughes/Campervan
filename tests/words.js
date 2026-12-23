// Every phrase the app has in language l: js/welcome (a first visit) and js/lang (everything else), as {dict, countries}.
const fs = require('fs'), path = require('path'), vm = require('vm'), JS = path.join(__dirname, '../js');
module.exports = l => {
  const dict = {}, countries = {}, twice = [];
  for (const d of ['welcome', 'lang']) vm.runInNewContext(fs.readFileSync(path.join(JS, d, l + '.js'), 'utf8'), { StillI18n: t => {
    twice.push(...Object.keys(t.dict).filter(k => k in dict)); Object.assign(dict, t.dict); Object.assign(countries, t.countries); } });
  return { dict, countries, twice };
};
