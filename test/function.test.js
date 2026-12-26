const assert = require('node:assert/strict'), { test, beforeEach } = require('node:test');
global.Twilio = require('twilio'); // Twilio puts this in place for every Function
const { handler, isOpen, SETTINGS } = require('../function.js');

const OWNER = SETTINGS.ownerPhone, SHOP = '+15125550199', CALLER = '+12145550142';
let sent, recent, failWith;
const client = { messages: { create: async (m) => { if (failWith && m.to === CALLER) throw Object.assign(new Error('refused'), { code: failWith }); sent.push(m); return m; }, list: async (q) => { client.asked = q; return recent; } } };
const context = { getTwilioClient: () => client, DOMAIN_NAME: 'shop.twil.io', PATH: '/missed' };
const send = (event) => new Promise((ok, no) => { handler(context, event, (error, result) => (error ? no(error) : ok(result.toString()))); });
/** Follows a URL that Twilio would call next. */
const follow = (xml, attribute, event) => { const url = new URL(xml.match(new RegExp(`${attribute}="([^"]+)"`))[1].replace(/&amp;/g, '&')); assert.equal(url.origin + url.pathname, 'https://shop.twil.io/missed'); return send({ ...Object.fromEntries(url.searchParams), ...event }); };
const texts = (to) => sent.filter((m) => m.to === to).map((m) => m.body);
const call = { From: CALLER, To: SHOP, CallSid: 'CA1' };
beforeEach(() => { sent = []; recent = []; failWith = 0; SETTINGS.ring = true; });

test('a call rings your phone and asks you to press 1', async () => {
  const xml = await send(call), ask = await follow(xml, ' url', { From: SHOP, To: OWNER });
  assert.match(xml, /<Dial[^>]*timeout="20"/);
  assert.match(xml, new RegExp(`>\\${OWNER}</Number>`));
  assert.match(ask, /<Gather[^>]*numDigits="1"[\s\S]*Press 1 to answer/);
  assert.equal((await follow(ask, 'action', { From: SHOP, To: OWNER, Digits: '1' })).includes('Hangup'), false);
  assert.match(await follow(xml, 'action', { ...call, DialCallStatus: 'completed', DialBridged: 'true' }), /<Hangup/);
  assert.deepEqual(sent, [], 'an answered call sends nothing');
});

test('nobody picks up: the caller gets one text and you are told', async () => {
  const after = await follow(await send(call), 'action', { ...call, DialCallStatus: 'no-answer' });
  assert.match(after, /We will text you now[\s\S]*<Record/);
  assert.equal(texts(CALLER).length, 1);
  assert.match(texts(CALLER)[0], /this is Summit Air & Heating/);
  assert.deepEqual(texts(OWNER), ['Missed call from (214) 555-0142. I sent them a text.']);
  assert.ok(sent.every((m) => m.from === SHOP));
});

test('voicemail picks up: nobody presses 1, so the caller still gets the text, once', async () => {
  const xml = await send(call), ask = await follow(xml, ' url', { From: SHOP, To: OWNER });
  const redirect = ask.match(/<Redirect>([^<]+)</)[1].replace(/&amp;/g, '&');
  assert.match(await send({ ...Object.fromEntries(new URL(redirect).searchParams), From: SHOP, To: OWNER }), /<Hangup/);
  await follow(xml, 'action', { ...call, DialCallStatus: 'completed', DialBridged: 'false' });
  assert.equal(texts(CALLER).length, 1);
});

test('forwarded calls get the text at once, without ringing you again', async () => {
  SETTINGS.ring = false;
  const xml = await send(call);
  assert.ok(!xml.includes('<Dial') && xml.includes('<Record'));
  assert.equal(texts(CALLER).length, 1);
  await follow(xml, 'action', { ...call, RecordingUrl: 'https://api.twilio.com/rec/1' });
  assert.match(texts(OWNER).at(-1), /Voicemail from \(214\) 555-0142: https:\/\/api\.twilio\.com\/rec\/1/);
});

test('does not text the same caller twice, hidden numbers, staff or you', async () => {
  SETTINGS.ring = false;
  recent = [{}];
  await send(call);
  assert.deepEqual([client.asked.to, client.asked.from], [CALLER, SHOP]);
  recent = []; SETTINGS.neverText = ['+15125550111'];
  for (const From of ['anonymous', '+266696687', '+442079460000', '+15125550111', OWNER, undefined]) await send({ ...call, From });
  SETTINGS.neverText = [];
  assert.ok(sent.every((m) => m.to === OWNER));
  assert.equal(sent.length, 7, 'you hear about every missed call');
});

test('says why a text failed, and the caller still hears a normal message', async () => {
  SETTINGS.ring = false;
  for (const [code, words] of [[21610, /opted out/], [21614, /landline/], [30034, /failed \(30034\)/]]) {
    failWith = code; sent = [];
    assert.match(await send(call), /sorry we missed you/);
    assert.match(texts(OWNER)[0], words);
  }
});

test('texts go both ways between customers and your phone', async () => {
  assert.ok(!(await send({ From: CALLER, To: SHOP, Body: 'My AC is out' })).includes('<Message'));
  assert.deepEqual(texts(OWNER), ['(214) 555-0142: My AC is out']);
  for (const Body of ['214-555-0142 On my way', '(214) 555-0142: On my way', '+1 214 555 0142 On my way', '2145550142 On my way']) {
    sent = [];
    assert.match(await send({ From: OWNER, To: SHOP, Body }), /Sent to \(214\) 555-0142/);
    assert.deepEqual(sent, [{ to: CALLER, from: SHOP, body: 'On my way' }]);
  }
  sent = [];
  assert.match(await send({ From: OWNER, To: SHOP, Body: 'On my way' }), /start with their number/);
  await send({ From: CALLER, To: SHOP, Body: 'STOP' });
  assert.deepEqual(sent, [], 'STOP is handled by Twilio itself');
});

test('knows the opening hours in your time zone, also in summer', () => {
  assert.equal(isOpen(new Date('2027-01-13T14:30:00Z')), true); // Wednesday 8:30 in Chicago
  assert.equal(isOpen(new Date('2027-01-13T13:30:00Z')), false); // 7:30
  assert.equal(isOpen(new Date('2027-07-14T13:30:00Z')), true); // 8:30, summer time
  assert.equal(isOpen(new Date('2027-01-16T18:00:00Z')), false); // Saturday
  SETTINGS.hours.wed = '18:00-02:00';
  assert.equal(isOpen(new Date('2027-01-14T01:00:00Z')), true); // Wednesday 19:00, a night shift
  SETTINGS.hours.wed = '08:00-17:00';
});

test('a problem inside never leaves the caller in silence', async () => {
  const broken = { ...context, PATH: '/missed', getTwilioClient: () => ({ messages: { create: async () => { throw new Error('down'); }, list: async () => { throw new Error('down'); } } }) };
  SETTINGS.ring = false;
  const log = console.error; console.error = () => {};
  const xml = await new Promise((ok) => { handler(broken, call, (_, r) => ok(r.toString())); });
  console.error = log;
  assert.match(xml, /<Say>/);
});
