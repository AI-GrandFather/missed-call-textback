// Missed-call text-back: one Twilio Function. Paste it into Twilio, change the settings, press Deploy.
// Guide and free settings page: https://ai-grandfather.github.io/missed-call-textback/

const SETTINGS = {
  business: 'Summit Air & Heating',
  ownerPhone: '+15125550100', // your cell phone. Customers never see it
  ring: true, // true: ring your phone first. false: calls arrive here because you already missed them
  ringSeconds: 20,
  openText: 'Hi, this is {business}. Sorry we missed your call! What can we help you with?',
  closedText: 'Hi, this is {business}. We are closed right now, but tell us what you need and we will call you back first thing.',
  hours: { mon: '08:00-17:00', tue: '08:00-17:00', wed: '08:00-17:00', thu: '08:00-17:00', fri: '08:00-17:00' }, // days that are not listed are closed
  timeZone: 'America/Chicago',
  quietHours: 24, // the same caller gets one text in this many hours
  neverText: [], // numbers of staff and suppliers, such as '+15125550111'
};

exports.handler = async function (context, event, callback) {
  const client = context.getTwilioClient();
  const step = event.step || (event.Body !== undefined ? 'text' : 'call');
  const url = (name, more) => `https://${context.DOMAIN_NAME}${context.PATH}?${new URLSearchParams({ step: name, ...more })}`;
  const voice = new Twilio.twiml.VoiceResponse();
  try {
    if (step === 'text') return callback(null, await relayText(client, event));
    if (step === 'call') {
      if (SETTINGS.ring) {
        // Your phone asks you to press 1. Voicemail can't press 1, so it can never "answer" a customer.
        voice.dial({ timeout: SETTINGS.ringSeconds, answerOnBridge: true, action: url('after') }).number({ url: url('ask', { caller: event.From, business: event.To }) }, SETTINGS.ownerPhone);
      } else {
        await missed(client, event.From, event.To);
        sayMissed(voice, url);
      }
    } else if (step === 'ask') {
      const keys = voice.gather({ numDigits: 1, timeout: 6, action: url('key', { caller: event.caller, business: event.business }) });
      keys.say(`Call for ${SETTINGS.business}. Press 1 to answer.`);
      voice.redirect(url('key', { caller: event.caller, business: event.business }));
    } else if (step === 'key') {
      if (event.Digits !== '1') { // nobody pressed 1: it was voicemail, or you can't talk now
        await missed(client, event.caller, event.business);
        voice.hangup();
      }
    } else if (step === 'after') {
      // Twilio also says "completed" when voicemail picked up. That case is handled above.
      if (event.DialCallStatus !== 'completed') await missed(client, event.From, event.To);
      if (event.DialCallStatus !== 'completed' || event.DialBridged === 'false') sayMissed(voice, url);
      else voice.hangup();
    } else if (step === 'voicemail') {
      if (event.RecordingUrl) await tellOwner(client, event.To, `Voicemail from ${pretty(event.From)}: ${event.RecordingUrl}`);
      voice.hangup();
    }
  } catch (error) {
    console.error(error); // you find these in Twilio under Monitor, Logs
    voice.say('Sorry, we could not take your call. Please try again later.');
  }
  return callback(null, voice);
};

function sayMissed(voice, url) {
  voice.say(`Thanks for calling ${SETTINGS.business}. We are sorry we missed you. We will text you now. You can also leave a message after the tone.`);
  voice.record({ maxLength: 120, playBeep: true, action: url('voicemail') });
}

/** Texts the caller, and tells you. */
async function missed(client, caller, business) {
  const skip = await reasonNotToText(client, caller, business);
  let note = skip;
  if (!skip) {
    try {
      await client.messages.create({ to: caller, from: business, body: (isOpen() ? SETTINGS.openText : SETTINGS.closedText).replace(/\{business\}/g, SETTINGS.business) });
      note = 'I sent them a text.';
    } catch (error) {
      console.error(error);
      note = error.code === 21610 ? 'They opted out of texts, so call them.' : error.code === 21614 || error.code === 30006 ? 'It is a landline, so call them.' : `The text failed (${error.code || error.message}), so call them.`;
    }
  }
  await tellOwner(client, business, `Missed call from ${pretty(caller)}. ${note}`);
}

async function reasonNotToText(client, caller, business) {
  if (!/^\+1[2-9]\d{9}$/.test(caller || '')) return 'The number is hidden or not from the US or Canada, so no text was sent.';
  if (caller === SETTINGS.ownerPhone || caller === business || SETTINGS.neverText.includes(caller)) return 'This number is on your no-text list.';
  const since = new Date(Date.now() - SETTINGS.quietHours * 3600000);
  const recent = await client.messages.list({ to: caller, from: business, dateSentAfter: since, limit: 1 }).catch(() => []);
  return recent.length ? 'They already got a text from you recently.' : '';
}

/** Customers' texts go to your phone. Start your text with their number, and it goes back to them. */
async function relayText(client, event) {
  const reply = new Twilio.twiml.MessagingResponse(), body = event.Body.trim();
  if (event.From !== SETTINGS.ownerPhone) {
    const pictures = Number(event.NumMedia) > 0 ? ` [${event.NumMedia} picture(s), see your Twilio message log]` : '';
    if (!/^(?:stop|stopall|unsubscribe|cancel|end|quit|start|unstop|help|info)$/i.test(body)) await tellOwner(client, event.To, `${pretty(event.From)}: ${body}${pictures}`);
    return reply;
  }
  const [, number, text] = body.match(/^\+?1?[\s.-]*(\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4})[\s:,]+([\s\S]+)$/) || [];
  if (!number) {
    reply.message('To answer a customer, start with their number. Example: 512-555-0123 We can come at 3 pm.');
    return reply;
  }
  const to = `+1${number.replace(/\D/g, '')}`;
  try {
    await client.messages.create({ to, from: event.To, body: text });
    reply.message(`Sent to ${pretty(to)}.`);
  } catch (error) {
    reply.message(`Not sent to ${pretty(to)}: ${error.code === 21610 ? 'they opted out of texts' : error.message}`);
  }
  return reply;
}

async function tellOwner(client, business, body) {
  await client.messages.create({ to: SETTINGS.ownerPhone, from: business, body: body.slice(0, 1500) }).catch((error) => console.error(error));
}

function isOpen(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: SETTINGS.timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((p) => [p.type, p.value]));
  const [from, to] = (SETTINGS.hours[parts.weekday.toLowerCase()] || '').split('-'), time = `${parts.hour}:${parts.minute}`;
  return Boolean(from && to) && (from <= to ? time >= from && time < to : time >= from || time < to);
}

function pretty(phone) {
  const m = String(phone || '').match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : phone || 'a hidden number';
}

exports.isOpen = isOpen;
exports.SETTINGS = SETTINGS;
