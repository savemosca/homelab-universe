# Questions to a language model

```yaml
assistant:
  url: http://litellm.example:4000/v1
  model: small-model
  deepModel: small-model-reasoning   # optional: the button "Think it over"
  credentialsDir: /run/assistant     # the field `key`; leave it out if none is needed
```

Any server with the OpenAI chat API works. Without this block the button **Ask** is not there.

The server looks up what a question is about and sends only that, about 6,000 tokens at most, with the names of everything on the map and the last three
questions. The map's own rules do the counting: causes, *What if it stops?*, the steps to switch something off and the list of things to do.
The model explains them. It can read nothing else. Asked to, it handles the map as you would: opens, lights up and colours, simulates a stop, starts a tour, goes
back in time, changes the look (`server/assistant/acts.ts` has the whole list). Nothing on that list reaches the homelab.

It knows the legend, what lights up each sign now, and what was seen in the last hours (`server/assistant/signs.ts`). It does not judge: the worst, the safest and the fullest
are worked out from the readings, and a sentence that compares is held against them before it is shown (`server/assistant/verdicts.ts`).

What it is sent describes your homelab, holes and open addresses included: choose a model that runs at home, or a provider you trust with that.
Questions are answered one at a time, with up to three waiting. The server keeps none; the browser forgets them when the tab closes.

On a small computer the first words take ten seconds or more, most of them spent on reading the facts.

## By voice

```yaml
assistant:
  url: http://litellm.example:4000/v1
  model: small-model
  speech:
    url: http://speech.example:8000/v1   # optional: if it is another server
    credentialsDir: /run/speech          # optional, only with a url: the field `key`
    listen: whisper-model                # speech to text
    speak: voice-model                   # text to speech
    voice: name-of-voice
    language: it                         # optional: the language of your questions
```

Any server with the OpenAI audio API works (`/audio/transcriptions` and `/audio/speech`, which has to give MP3), such as Speaches. With only `listen` you speak and read; with only `speak`
you type, and **Read aloud** is below each answer. The key of the chat model is never sent to another `url`.

Press the microphone, speak, and press again: the question is asked at once and the answer is read out sentence by sentence, while the rest is still being written. Code is left out. A question may last a minute.

- **HTTPS.** Browsers give the microphone only to pages that came over HTTPS, or from `localhost`. Elsewhere the button is not there.
- **What is sent.** `listen` gets the recording and the names on the map, up to 600 characters: without them the names of apps are misheard. `speak` gets the text of the answer. The map keeps no sound.
- **Language.** Without `language` the model guesses it, and a short question may be taken for another language. Many voices speak only one: choose one that speaks yours.

The demo has no speech models: it always hears the same question, and hums.
