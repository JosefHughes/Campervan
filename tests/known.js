// Every place we know of (base/t), verified or not, in place of the published ones (data/t): for checks of what the app answers about a place
// and how it ranks them. A place hidden today is published the day it is verified, and its answers must be right then.
const fs = require('fs'), path = require('path'), T = path.join(__dirname, '../base/t');
module.exports = async ctx => {
  const tiles = Object.fromEntries(fs.readdirSync(T).map(f => [f.slice(0, -5), {}]));
  await ctx.route(/\/data\/index\.json/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ tiles }) }));
  await ctx.route(/\/data\/t\/-?\d+_-?\d+\.json/, r => r.fulfill({ contentType: 'application/json', path: path.join(T, r.request().url().match(/t\/(-?\d+_-?\d+\.json)/)[1]) }));
};
