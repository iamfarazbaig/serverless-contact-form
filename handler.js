'use strict';

const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const querystring = require('querystring');
const URL = require('url').URL;

const ses = new SESClient({ region: process.env.AWS_REGION || 'eu-west-1' });

function allowedRedirect(value) {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return null;
  try {
    const target = new URL(value);
    if (target.protocol !== 'https:' || target.username || target.password) return null;
    const allowed = (process.env.ALLOWED_REDIRECT_ORIGINS || '').split(',').map(s => s.trim());
    return allowed.includes(target.origin) ? target.href : null;
  } catch (error) {
    return null;
  }
}

function createHandler(sendEmail) {
return (event, context, callback) => {
  const respond = (statusCode, body) => callback(null, { statusCode, body });
  if (!event || typeof event.body !== 'string' || Buffer.byteLength(event.body, 'utf8') > 32768) {
    return respond(400, 'Invalid form data');
  }
  const fields = querystring.parse(event.body);
  if (['name', 'email', 'message'].some(k => typeof fields[k] !== 'string')) {
    return respond(400, 'Name, email and message are required');
  }
  const name = fields.name.trim(), email = fields.email.trim(), message = fields.message.trim();
  if (!name || name.length > 200 || /[\r\n]/.test(fields.name) ||
      !email || email.length > 254 || /[\r\n]/.test(fields.email) ||
      !/^[^\s<>@,;:"\\]+@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(email) ||
      !message || message.length > 10000 || /<a\b/i.test(message)) {
    return respond(400, 'Invalid form data');
  }
  let redirect = null;
  if (fields.redirectUrl !== undefined) {
    redirect = allowedRedirect(fields.redirectUrl);
    if (!redirect) return respond(400, 'Invalid redirect URL');
  }

  sendEmail({
    Destination: { ToAddresses: ['YOUR NAME <your_email@domain.com>'] },
    Message: {
      Body: { Text: { Data: 'Website message from ' + name + ' <' + email + '>\n\n' + message, Charset: 'UTF-8' } },
      Subject: { Data: 'Website message from ' + name, Charset: 'UTF-8' }
    },
    Source: "Contact Form <your_email@domain.com>",
    ReplyToAddresses: [email]
  }).then(() => {
    if (redirect) return callback(null, { statusCode: 302, headers: { Location: redirect }, body: '' });
    return respond(200, 'success');
  }).catch(() => respond(502, 'Message could not be sent'));
};
}
module.exports.createHandler = createHandler;
module.exports.processFormData = createHandler(params => ses.send(new SendEmailCommand(params)));
