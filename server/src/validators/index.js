module.exports = {
  ...require('./auth.validator'),
  ...require('./driver.validator'),
  ...require('./booking.validator'),
  ...require('./admin.validator'),
  ...require('./payment.validator'),
  ...require('./otp.validator'),
  ...require('./email.validator'),
  ...require('./common.validator'),
};
