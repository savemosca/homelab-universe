import { readSecrets, type Credentials, type SecretStore } from '../openbao.ts'
import { Trouble } from '../trouble.ts'

/** The key of a model, read anew for each question so that a new one works at once. None is needed for a server that asks for none. */
export async function keyOf(login: Credentials, secrets?: Pick<SecretStore, 'read'>) {
  if (!login.secret && !login.credentialsDir) return
  try { return (await readSecrets(secrets)(login, 'key')).data.key } catch { throw new Trouble('The key of the model is missing.') }
}
