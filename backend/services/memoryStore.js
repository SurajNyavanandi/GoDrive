const mongoose = require('mongoose');
const { DEFAULT_PRICING } = require('../config/constants');

const memoryStore = {
  drivers: [],
  reviews: [],
  bookings: [],
  adminHistory: [],
  users: [],
  pricing: {
    key: 'global_pricing',
    ...DEFAULT_PRICING,
  },
};

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = {
  memoryStore,
  isDbConnected,
};
