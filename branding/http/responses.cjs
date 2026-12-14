'use strict';

const compression = require('compression');
const { parse } = require('graphql');
const { constants } = require('node:zlib');

const metadataReads = new Map([
  ['ObjectMetadataItems', 'objects'],
  ['FindAllViews', 'getViews'],
  ['FindFieldsWidgetViews', 'getViews'],
  ['FindTableWidgetViews', 'getViews'],
  ['FindAllRecordPageLayouts', 'getPageLayouts'],
  ['FindAllRecordFormPageLayouts', 'getPageLayouts'],
  ['FindMinimalMetadata', 'minimalMetadata'],
  ['FindManyCommandMenuItems', 'commandMenuItems'],
]);

// Operation names come from clients. Check the actual selection too, so that
// login, user data and token mutations cannot opt in by changing their name.
function isMetadataRead(body) {
  const root = metadataReads.get(body?.operationName);
  if (!root || typeof body.query !== 'string' || body.query.length > 65536) return false;
  try {
    const operations = parse(body.query, { noLocation: true, maxTokens: 8192 }).definitions
      .filter(node => node.kind === 'OperationDefinition');
    const [operation] = operations;
    if (operations.length !== 1 || operation.operation !== 'query' ||
        operation.name?.value !== body.operationName) return false;
    const fields = operation.selectionSet.selections;
    return fields.length === 1 && fields[0].kind === 'Field' &&
      !fields[0].alias && fields[0].name.value === root;
  } catch {
    return false;
  }
}

const encode = compression({
  threshold: 4096,
  level: 3,
  brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: 3 } },
  filter(req, res) {
    if (res.statusCode !== 200 || res.hasHeader('Content-Range')) return false;
    const type = String(res.getHeader('Content-Type')).split(';')[0];
    return req.method === 'POST' ? type === 'application/json' || type === 'application/graphql-response+json'
      : type === 'application/javascript' || type === 'text/javascript';
  },
});

module.exports = function compressWorkspaceResponses(req, res, next) {
  if (!req.headers.range && (
    (req.method === 'POST' && req.path === '/metadata' && isMetadataRead(req.body)) ||
    (req.method === 'GET' && /^\/rest\/(?:front-components|front-component-shared-dependencies|sdk-client)\//.test(req.path))
  )) return encode(req, res, next);
  return next();
};
