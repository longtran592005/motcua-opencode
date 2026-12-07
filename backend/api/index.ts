import 'dotenv/config'
import { assertProductionSecrets, assertSignatureSecret } from '../src/config/env'
import { createApp } from '../src/app'

assertProductionSecrets()
assertSignatureSecret()

export default createApp()
