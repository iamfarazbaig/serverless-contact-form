const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHandler } = require('../handler');
const invoke = (handler, body) => new Promise(resolve => handler({body}, {}, (_, response) => resolve(response)));
test('validates input and safely calls SES v3 adapter', async () => {
  const calls = [];
  const handler = createHandler(async params => { calls.push(params); });
  assert.equal((await invoke(handler, 'name=test&email=bad&message=hello')).statusCode, 400);
  assert.equal(calls.length, 0);
  assert.equal((await invoke(handler, 'name=test&email=test%40example.com&message=hello')).statusCode, 200);
  assert.deepEqual(calls[0].ReplyToAddresses, ['test@example.com']);
  assert.equal((await invoke(handler, 'name=test&email=test%40example.com&message=hello&redirectUrl=http%3A%2F%2Fexample.com')).statusCode, 400);
  const failed = createHandler(async () => { throw new Error('fake transport failure'); });
  assert.equal((await invoke(failed, 'name=test&email=test%40example.com&message=hello')).statusCode, 502);
});
