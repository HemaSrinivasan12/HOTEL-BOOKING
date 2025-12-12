import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
dotenv.config();
const app = express();
app.use(express.json());
app.use(cors({
  origin: '*', 
  credentials: true
}));

app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`, req.body);
  next();
});
const mongoUrl = process.env.MONGODB_URL || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/hotelBookingApp';

mongoose
  .connect(mongoUrl, { dbName: "hotelBookingApp" })
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => {
    console.log("❌ DB Error:", err.message);
    process.exit(1);
  });
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});
const User = mongoose.model("User", userSchema);
const hotelSchema = new mongoose.Schema({
  name: String,
  location: String,
  price: Number,
  description: String,
  createdAt: { type: Date, default: Date.now }
});
const Hotel = mongoose.model("Hotel", hotelSchema);
const bookingSchema = new mongoose.Schema({
  customerName: { type: String, required: true },
  address: { type: String, required: true },
  phone: { type: String, required: true },
  persons: { type: Number, required: true, min: 1 },
  pricePerPerson: { type: Number, required: true, min: 0 },
  roomsAvailable: { type: Number, required: true, min: 0 },
  roomsToBook: { type: Number, required: true, min: 1 },
  totalPrice: { type: Number, required: true, min: 0 },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now }
});
const Booking = mongoose.model('Booking', bookingSchema);
const auth = (req, res, next) => {
  const token = req.header("Authorization")?.split(" ")[1];
  if (!token) return res.status(401).json({ msg: "No token provided" });
  try {
    const jwtSecret = process.env.JWT_SECRET || "default-secret-change-in-production";
    const decoded = jwt.verify(token, jwtSecret);
    req.user = decoded.id;
    next();
  } catch (err) {
    res.status(401).json({ msg: "Invalid token" });
  }
};
app.post("/auth/register", async (req, res) => {
  try {
    console.log("Registration request received:", req.body);
    const { username, password } = req.body;

    if (!username || !password) {
      console.log("Missing username or password");
      return res.status(400).json({ msg: "Username and password are required" });
    }

    const existing = await User.findOne({ username });
    if (existing) {
      console.log("User already exists:", username);
      return res.status(400).json({ msg: "User already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);

    const newUser = new User({ username, password: hashed });
    await newUser.save();
    console.log("User registered successfully:", username);

    res.status(201).json({ msg: "Registered Successfully" });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).json({ error: err.message });
  }
});
app.post('/bookings', auth, async (req, res) => {
  try {
    const {
      customerName,
      address,
      phone,
      persons,
      pricePerPerson,
      roomsAvailable,
      roomsToBook,
      notes
    } = req.body;

    if (roomsToBook > roomsAvailable) {
      return res.status(400).json({ msg: 'Not enough rooms available' });
    }

    const totalPrice = Number(persons) * Number(pricePerPerson);

    const booking = new Booking({
      customerName,
      address,
      phone,
      persons,
      pricePerPerson,
      roomsAvailable,
      roomsToBook,
      totalPrice,
      notes
    });
    await booking.save();
    res.status(201).json({ msg: 'Booking created', booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/bookings', auth, async (_req, res) => {
  try {
    const bookings = await Booking.find().sort({ createdAt: -1 });
    res.json(bookings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.put('/bookings/:id', auth, async (req, res) => {
  try {
    const {
      customerName,
      address,
      phone,
      persons,
      pricePerPerson,
      roomsAvailable,
      roomsToBook,
      notes
    } = req.body;

    if (roomsToBook && roomsAvailable && Number(roomsToBook) > Number(roomsAvailable)) {
      return res.status(400).json({ msg: 'Not enough rooms available' });
    }

    const update = {
      customerName,
      address,
      phone,
      persons,
      pricePerPerson,
      roomsAvailable,
      roomsToBook,
      notes,
    };

    if (persons != null && pricePerPerson != null) {
      update.totalPrice = Number(persons) * Number(pricePerPerson);
    }

    const booking = await Booking.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!booking) return res.status(404).json({ msg: 'Booking not found' });
    res.json({ msg: 'Booking updated', booking });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.delete('/bookings/:id', auth, async (req, res) => {
  try {
    const deleted = await Booking.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ msg: 'Booking not found' });
    res.json({ msg: 'Booking deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post("/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ msg: "Username and password are required" });
    }

    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ msg: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ msg: "Wrong password" });

    const jwtSecret = process.env.JWT_SECRET || "default-secret-change-in-production";
    const token = jwt.sign({ id: user._id }, jwtSecret, {
      expiresIn: "7d"
    });
    res.json({ msg: "Login Successful", token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post("/hotels", auth, async (req, res) => {
  try {
    const hotel = new Hotel(req.body);
    await hotel.save();
    res.json({ msg: "Hotel Added", hotel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get("/hotels", async (req, res) => {
  try {
    const hotels = await Hotel.find();
    res.json(hotels);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.get("/hotels/:id", async (req, res) => {
  try {
    const hotel = await Hotel.findById(req.params.id);
    if (!hotel) return res.status(404).json({ msg: "Hotel not found" });
    res.json(hotel);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.put("/hotels/:id", auth, async (req, res) => {
  try {
    const hotel = await Hotel.findByIdAndUpdate(req.params.id, req.body, {
      new: true
    });
    if (!hotel) return res.status(404).json({ msg: "Hotel not found" });
    res.json({ msg: "Hotel Updated", hotel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.delete("/hotels/:id", auth, async (req, res) => {
  try {
    const hotel = await Hotel.findByIdAndDelete(req.params.id);
    if (!hotel) return res.status(404).json({ msg: "Hotel not found" });
    res.json({ msg: "Hotel Deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
