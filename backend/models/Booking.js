const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    driverId: {
      type: String,
      required: [true, 'Driver ID is required'],
      index: true,
    },
    driverName: {
      type: String,
      trim: true,
    },
    driverPhone: {
      type: String,
      trim: true,
    },
    pickupAddress: {
      type: String,
      trim: true,
      default: '',
    },
    pickupLocation: {
      type: String,
      trim: true,
    },
    mapsUrl: {
      type: String,
      trim: true,
    },
    coords: {
      type: mongoose.Schema.Types.Mixed,
    },
    customerName: {
      type: String,
      trim: true,
      default: 'Customer',
    },
    customerPhone: {
      type: String,
      required: [true, 'Customer mobile number is required'],
      trim: true,
      index: true,
    },
    totalCost: {
      type: Number,
      min: 0,
    },
    date: {
      type: String,
    },
    time: {
      type: String,
    },
    bookingDate: {
      type: String,
    },
    bookingTime: {
      type: String,
    },
    dutyCategory: {
      type: String,
    },
    hours: {
      type: mongoose.Schema.Types.Mixed,
    },
    driverType: {
      type: String,
    },
    carType: {
      type: String,
    },
    transmission: {
      type: String,
    },
    passengerNotes: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['Confirmed', 'Completed', 'Cancelled', 'In Progress'],
      default: 'Confirmed',
      index: true,
    },
    adAttribution: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform: (doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Performance compound & single indexes for customer/driver lookups & admin dashboard
bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ bookingDate: 1 });
bookingSchema.index({ driverId: 1, customerPhone: 1, createdAt: -1 });
bookingSchema.index({ customerPhone: 1, createdAt: -1 });
bookingSchema.index({ driverId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ driverId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ status: 1, bookingDate: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
