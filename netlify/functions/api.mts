import { tratarRequisicao } from '../../server/api';

export default (req: Request) => tratarRequisicao(req);

export const config = { path: '/api/*' };
