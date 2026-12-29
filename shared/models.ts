/** Models that whoever runs this may replace with files of their own, see docs/models.md. Everything the server gives out and the page asks for is named here. */
export interface Slot {
  what: string
  /** Objects that have to be in the file by this name, because they move by themselves. Without any, the whole file is one piece. */
  parts?: readonly string[]
}
export const MODELS = {
  keeper: { what: 'Who looks out of the bathysphere' },
  diver: { what: 'Who walks over the sand and bores into it', parts: ['body', 'leg', 'arm', 'sleeve', 'drill'] },
  bathysphere: { what: 'The bathysphere' },
  radio: { what: 'The old radio' },
  bronzes: { what: 'The two bronzes in the sand' },
  temple: { what: 'The fallen column and the jars' },
  delivery: { what: 'The small boat that brings a new version' },
  submarine: { what: 'The boat that went down, beside whoever looks' },
  chest: { what: 'The chest behind whoever looks' },
  statue: { what: 'The statue in the ruins' },
  house: { what: 'The house that somebody lives in' },
  vending: { what: 'The machine that sold drinks' },
  computer: { what: 'The old computer with the goldfish' },
  lighthouse: { what: 'What of the lighthouse is above the water' },
  rooftop: { what: 'What stands on a roof of the city' },
  giant: { what: 'The giants between the towers' },
  neon: { what: 'The pictures in neon on the towers', parts: ['one', 'two', 'three', 'four'] },
} as const satisfies Record<string, Slot>
export type ModelName = keyof typeof MODELS
export const isModel = (name: string): name is ModelName => Object.hasOwn(MODELS, name)
