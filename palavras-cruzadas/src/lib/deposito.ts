import { ARTEFATO } from './ambiente';
import { Armazenamento } from './armazenamento';
import { nuvem } from './nuvem';

export const deposito = new Armazenamento(ARTEFATO ? nuvem : undefined);
