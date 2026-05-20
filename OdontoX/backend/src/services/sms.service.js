const https = require("https");
const ApiError = require("../utils/ApiError");

const requireTwilioConfig = () => {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  if (!accountSid || !authToken || !fromNumber) {
    throw new ApiError(503, "SMS delivery is not configured");
  }

  return { accountSid, authToken, fromNumber };
};

const sendSms = ({ to, body }) => {
  const { accountSid, authToken, fromNumber } = requireTwilioConfig();
  const payload = new URLSearchParams({
    To: to,
    From: fromNumber,
    Body: body,
  }).toString();

  return new Promise((resolve, reject) => {
    const request = https.request(
      {
        hostname: "api.twilio.com",
        path: `/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        method: "POST",
        auth: `${accountSid}:${authToken}`,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (response) => {
        let responseBody = "";
        response.on("data", (chunk) => {
          responseBody += chunk;
        });
        response.on("end", () => {
          if (response.statusCode >= 200 && response.statusCode < 300) {
            resolve();
            return;
          }

          reject(new ApiError(502, "SMS delivery failed"));
        });
      }
    );

    request.on("error", () => reject(new ApiError(502, "SMS delivery failed")));
    request.write(payload);
    request.end();
  });
};

module.exports = {
  sendSms,
};
