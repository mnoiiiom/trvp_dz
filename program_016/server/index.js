import express from 'express';
import { resolve } from 'path';
import { __dirname } from './globals.js';
import { readData, writeData } from './fileUtils.js';
import { isDate } from 'util/types';

const app = express();

const hostname = 'localhost';
const port = process.env.PORT || 4321;

// Справочник самолетов
const aircrafts = [
  { id: 'A320', name: 'Airbus A320', capacity: 180 },
  { id: 'B737', name: 'Boeing 737', capacity: 189 },
  { id: 'A380', name: 'Airbus A380', capacity: 525 },
  { id: 'B777', name: 'Boeing 777', capacity: 396 },
  { id: 'SSJ100', name: 'Sukhoi Superjet 100', capacity: 98 },
  { id: 'LM2017', name: 'Lancair Mako 17', capacity: 3 },
  { id: 'YK18T', name: 'ЯК Як-18Т', capacity: 3 }
];

var flights = [];
var bookings = [];

app.use(express.json());

app.use((request, response, next) => {
  console.log(
    (new Date()).toISOString(),
    request.ip,
    request.method,
    request.originalUrl
  );

  next();
});

app.use('/', express.static(
  resolve(__dirname, '..', 'public')
));


// Получение списка самолетов
app.get('/aircrafts', (request, response) => {
  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json(aircrafts);
});

// Получение всех рейсов
app.get('/flights', (request, response) => {
  // Добавляем брони к каждому рейсу (для фронтенда)
  const flightsWithBookings = flights.map(flight => ({
    ...flight,
    bookings: bookings.filter(b => b.flight_id === flight.flight_id)
  }));

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json(flightsWithBookings);
});

// Создание нового рейса
app.post('/flights', async (request, response) => {
  const { destination, dt, aircraft_id } = request.body;

  // Проверка существования самолета
  const aircraft = aircrafts.find(a => a.id === aircraft_id);
  if (!aircraft) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Самолет с указанным ID не найден'
      });
    return;
  }

  // Проверка дубликатов рейсов
  const duplicate = flights.find(f =>
    f.destination === destination &&
    f.dt === dt
  );

  if (duplicate) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: `Рейс в ${destination} на ${new Date(dt).toLocaleString('ru-RU')} уже существует`
      });
    return;
  }

  const flight_id = `FL${Date.now()}`;
  const newFlight = {
    flight_id: flight_id,
    destination,
    dt,
    aircraft_id
  };

  flights.push(newFlight);
  flights.sort((a, b) => new Date(a.dt) - new Date(b.dt));

  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: `Рейс в ${destination} успешно создан`,
      flight: newFlight
    });
});

// Редактирование рейса
app.put('/flights/:flightId', async (request, response) => {
  const { flightId } = request.params;
  const { destination, dt, aircraft_id } = request.body;

  const flightIndex = flights.findIndex(f => f.flight_id === flightId);
  if (flightIndex === -1) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Рейс не найден'
      });
    return;
  }

  // Проверка существования самолета
  const aircraft = aircrafts.find(a => a.id === aircraft_id);
  if (!aircraft) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Самолет с указанным ID не найден'
      });
    return;
  }

  // Проверка дубликатов
  const duplicate = flights.find(f =>
    f.flight_id !== flightId &&
    f.destination === destination &&
    f.dt === dt
  );

  if (duplicate) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: `Рейс в ${destination} на ${new Date(dt).toLocaleString('ru-RU')} уже существует`
      });
    return;
  }

  flights[flightIndex] = {
    ...flights[flightIndex],
    destination,
    dt,
    aircraft_id
  };

  flights.sort((a, b) => new Date(a.dt) - new Date(b.dt));
  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: 'Рейс успешно обновлен',
      flight: flights[flightIndex]
    });
});

// Удаление рейса
app.delete('/flights/:flightId', async (request, response) => {
  const { flightId } = request.params;

  const flightIndex = flights.findIndex(f => f.flight_id === flightId);
  if (flightIndex === -1) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Рейс не найден'
      });
    return;
  }

  const deletedFlight = flights[flightIndex];

  // Удаляем все брони для этого рейса
  bookings = bookings.filter(b => b.flight_id !== flightId);
  flights.splice(flightIndex, 1);

  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: `Рейс в ${deletedFlight.destination} успешно удален`
    });
});

// Создание новой брони
app.post('/flights/:flightId/bookings', async (request, response) => {
  const { flightId } = request.params;
  const { full_name } = request.body;

  const flight = flights.find(f => f.flight_id === flightId);
  if (!flight) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Рейс не найден'
      });
    return;
  }

  // Проверка вместимости самолета
  const aircraft = aircrafts.find(a => a.id === flight.aircraft_id);
  const flightBookings = bookings.filter(b => b.flight_id === flightId);

  // Проверка свободных мест
  if (flightBookings.length >= aircraft.capacity) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'На рейсе нет свободных мест'
      });
    return;
  }

  // Проверка, что человек еще не забронировал место на этот рейс
  const existingBooking = flightBookings.find(b => b.full_name === full_name);
  if (existingBooking) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Вы уже забронировали место на этот рейс'
      });
    return;
  }

  // Проверка на пересечение по времени с другими рейсами
  const userBookings = bookings.filter(b => b.full_name === full_name);
  const hasTimeConflict = userBookings.some(b => {
    const bFlight = flights.find(f => f.flight_id === b.flight_id);
    return bFlight && bFlight.dt === flight.dt;
  });

  if (hasTimeConflict) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Вы уже запланировали полет на это время'
      });
    return;
  }

  const booking_id = `BK${Date.now()}`;
  const newBooking = {
    booking_id: booking_id,
    full_name,
    flight_id: flightId
  };

  bookings.push(newBooking);
  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: `Бронь для ${full_name} успешно создана`,
      booking: newBooking
    });
});

// Редактирование брони (изменение ФИО)
app.put('/bookings/:bookingId', async (request, response) => {
  const { bookingId } = request.params;
  const { full_name } = request.body;

  const bookingIndex = bookings.findIndex(b => b.booking_id === bookingId);
  if (bookingIndex === -1) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Бронь не найдена'
      });
    return;
  }

  const booking = bookings[bookingIndex];
  const flightBookings = bookings.filter(b => b.flight_id === booking.flight_id);

  // Проверка, что новое ФИО не занято на этом рейсе
  const duplicate = flightBookings.find(b => b.booking_id !== bookingId && b.full_name === full_name);
  if (duplicate) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Бронь с таким ФИО уже существует на этом рейсе'
      });
    return;
  }

  // Проверка на пересечение по времени с другими рейсами
  const currentFlight = flights.find(f => f.flight_id === booking.flight_id);

  // Находим другие брони этого человека
  const otherUserBookings = bookings.filter(b => b.full_name === full_name && b.booking_id !== bookingId);
  const hasTimeConflict = otherUserBookings.some(b => {
    const bFlight = flights.find(f => f.flight_id === b.flight_id);
    return bFlight && bFlight.dt === currentFlight.dt;
  });

  if (hasTimeConflict) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'На это время у пассажира уже есть запланированный полет'
      });
    return;
  }

  bookings[bookingIndex].full_name = full_name;
  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: 'ФИО успешно изменено',
      booking: bookings[bookingIndex]
    });
});

// Удаление брони
app.delete('/bookings/:bookingId', async (request, response) => {
  const { bookingId } = request.params;

  const bookingIndex = bookings.findIndex(b => b.booking_id === bookingId);
  if (bookingIndex === -1) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Бронь не найдена'
      });
    return;
  }

  const deletedBooking = bookings[bookingIndex];
  bookings.splice(bookingIndex, 1);

  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: `Бронь для ${deletedBooking.full_name} успешно удалена`
    });
});

// Перенос брони с одного рейса на другой рейс
app.patch('/bookings/:bookingId/move', async (request, response) => {
  const { bookingId } = request.params;
  const { toFlightId } = request.body;

  const bookingIndex = bookings.findIndex(b => b.booking_id === bookingId);
  if (bookingIndex === -1) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Бронь не найдена'
      });
    return;
  }

  const booking = bookings[bookingIndex];
  const fromFlight = flights.find(f => f.flight_id === booking.flight_id);
  const toFlight = flights.find(f => f.flight_id === toFlightId);

  if (!toFlight) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(404)
      .json({
        error: 'Целевой рейс не найден'
      });
    return;
  }

  // Проверка одинакового пункта назначения
  if (fromFlight.destination !== toFlight.destination) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'Перенос возможен только на рейс с тем же пунктом назначения'
      });
    return;
  }

  // Проверка свободных мест на выбранном рейсе
  const aircraft = aircrafts.find(a => a.id === toFlight.aircraft_id);
  const toFlightBookings = bookings.filter(b => b.flight_id === toFlightId);

  if (toFlightBookings.length >= aircraft.capacity) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'На выбранном рейсе нет свободных мест'
      });
    return;
  }

  // Проверка, что человек еще не забронировал место на выбранном рейсе
  const duplicate = toFlightBookings.find(b => b.full_name === booking.full_name);
  if (duplicate) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'У вас уже есть бронь на выбранном рейсе'
      });
    return;
  }

  // Проверка на пересечение по времени с другими рейсами (при переносе)
  const otherUserBookings = bookings.filter(b => b.full_name === booking.full_name && b.booking_id !== bookingId);
  const hasTimeConflict = otherUserBookings.some(b => {
    const bFlight = flights.find(f => f.flight_id === b.flight_id);
    return bFlight && bFlight.dt === toFlight.dt;
  });

  if (hasTimeConflict) {
    response
      .setHeader('Content-Type', 'application/json')
      .status(400)
      .json({
        error: 'На время выбранного рейса у вас уже есть запланированный полет'
      });
    return;
  }

  bookings[bookingIndex].flight_id = toFlightId;
  await writeData({ flights, bookings });

  response
    .setHeader('Content-Type', 'application/json')
    .status(200)
    .json({
      info: `Бронь успешно перенесена на рейс в ${toFlight.destination}`,
      booking: bookings[bookingIndex]
    });
});

app.listen(port, hostname, async (err) => {
  if (err) {
    console.error('Error: ', err);
    return;
  }

  console.log(`Server started at http://${hostname}:${port}`);

  const dataFromFile = await readData();
  if (dataFromFile && dataFromFile.flights) {
    flights = dataFromFile.flights || [];
    bookings = dataFromFile.bookings || [];
  }

  console.log(`Loaded ${flights.length} flights and ${bookings.length} bookings`);
});
