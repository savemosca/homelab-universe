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
