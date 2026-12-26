# missed-call-textback

**Text back every missed call, from your own Twilio number.** One file you paste into Twilio. No server, no monthly software.

**[Fill in the form and copy your code](https://ai-grandfather.github.io/missed-call-textback/)**

[![CI](https://github.com/AI-GrandFather/missed-call-textback/actions/workflows/ci.yml/badge.svg)](https://github.com/AI-GrandFather/missed-call-textback/actions/workflows/ci.yml) [![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![The settings form next to a preview of the texts a customer gets](docs/screenshot.png)

When a plumber is under a sink, the phone rings out and the customer calls the next name on the list. This sends that customer a text within seconds, so the conversation goes on.

## What it does

- **Rings your cell first.** You press 1 to answer. If you don't, the customer gets a text and can leave a voicemail.
- **Voicemail never counts as an answer.** Twilio reports a call as "completed" when your voicemail picks up, so many simple setups send nothing in that case. This one still does.
- **Two different texts**, for when you are open and when you are closed, in your time zone.
- **Texts go both ways.** Replies come to your cell. To answer, start with their number: `512-555-0123 We can come at 3 pm`. Customers only see your business number.
- **Doesn't annoy people.** One text per caller in 24 hours, and none to hidden numbers, foreign numbers or your staff.
- **You hear about every missed call**, and why, if a text wasn't sent.

## Set it up

You need a [Twilio](https://www.twilio.com) account and a phone number there. Twilio charges for the number, the minutes and the texts.

1. Make your code with [the form](https://ai-grandfather.github.io/missed-call-textback/), or copy [`function.js`](function.js) and change the settings at the top.
2. In the Twilio Console, open **Functions and Assets, Services** and create a service. Add a function named `/missed`, replace its content with your code, and leave it on **Protected**. Press **Save**, then **Deploy All**.
3. In your phone number's settings, set **A call comes in** and **A message comes in** to **Function**, your service and `/missed`.
4. Register the number for business texting (A2P 10DLC, or toll-free verification). Without it, [Twilio blocks texts to US phones](https://www.twilio.com/docs/api/errors/30034). Approval can take days, so start with this.
5. Call the number from another phone and let it ring.

**Want to keep your current number?** Choose "I keep my number and forward missed calls" in the form, and ask your phone company to forward unanswered calls to the Twilio number. The texts then come from the Twilio number.

## Good to know

- **How it was tested:** nine tests play through whole calls with Twilio's own library, and check every text that goes out. It has not been tested by me on a live phone line yet, so make a few test calls before you rely on it. If something differs, [tell me](https://github.com/AI-GrandFather/missed-call-textback/issues/new).
- Landlines can't receive texts. Twilio often finds out only after sending, so look at the message log in Twilio if somebody doesn't answer.
- People who reply STOP are blocked by Twilio itself, and you are told to call them instead.
- The rules for business texts differ by state and by trade. This is not legal advice.
- It works for US and Canadian numbers.

## Want it done for you, with booking?

I set up everything, including the registration. The bigger version also asks what is wrong, checks the zip code and offers times from your calendar. Fixed price: [atharbuilds.com/ringback-ai](https://atharbuilds.com/ringback-ai/).

## License

[MIT](LICENSE). Not affiliated with Twilio.
