const $ = (id) => document.getElementById(id);
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
$('days').innerHTML = DAYS.map(([id, name], i) => `<div class="${i > 4 ? 'off' : ''}"><label><input type="checkbox" id="${id}"${i > 4 ? '' : ' checked'}>${name.slice(0, 3)}</label><input type="time" id="${id}-from" value="08:00" aria-label="${name}, open from"><input type="time" id="${id}-to" value="17:00" aria-label="${name}, open until"></div>`).join('');
const source = await fetch('function.txt').then((r) => r.text());
const quote = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\s*[\r\n\u2028\u2029]+\s*/g, ' ')}'`;

/** (512) 555-0100 becomes +15125550100. Empty when it is not a US or Canadian number. */
function phone(text) { const d = text.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return /^[2-9]\d{9}$/.test(d) ? `+1${d}` : ''; }

function update() {
  const business = $('business').value.trim() || 'your business', owner = phone($('ownerPhone').value);
  const fill = (s) => s.replace(/\{business\}/g, business);
  $('who').textContent = business;
  $('openBubble').textContent = fill($('openText').value);
  $('closedBubble').textContent = fill($('closedText').value);
  const hours = DAYS.filter(([id]) => { $(id).closest('div').className = $(id).checked ? '' : 'off'; return $(id).checked && $(`${id}-from`).value && $(`${id}-to`).value; }).map(([id]) => `${id}: '${$(`${id}-from`).value}-${$(`${id}-to`).value}'`);
  const values = { business: quote(business), ownerPhone: quote(owner || '+15125550100'), ring: String(document.querySelector('[name=ring]:checked').value === 'yes'), openText: quote($('openText').value.trim()), closedText: quote($('closedText').value.trim()), hours: `{ ${hours.join(', ')} }`, timeZone: quote($('timeZone').value) };
  let code = source;
  for (const [name, value] of Object.entries(values)) code = code.replace(new RegExp(`^(  ${name}: )(?:'(?:[^'\\\\]|\\\\.)*'|\\{.*?\\}|true|false)`, 'm'), (_, start) => start + value);
  $('code').textContent = code;
  $('problem').textContent = $('ownerPhone').value && !owner ? 'That cell phone number is not a US or Canadian number.' : '';
  return owner;
}
$('form').addEventListener('input', update);
$('form').addEventListener('submit', (e) => e.preventDefault());
$('copy').addEventListener('click', async () => {
  if (!update()) { $('problem').textContent = 'Fill in your cell phone number first.'; $('ownerPhone').focus(); return; }
  try { await navigator.clipboard.writeText($('code').textContent); $('copy').textContent = 'Copied'; } catch { getSelection().selectAllChildren($('code')); $('copy').textContent = 'Selected. Press copy.'; }
  setTimeout(() => { $('copy').textContent = 'Copy the code'; }, 2500);
});
update();
