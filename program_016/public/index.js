document.addEventListener('DOMContentLoaded', () => {
  const app = new App();
  app.init();
});

class AppModel {
  static async getAircrafts() {
    const response = await fetch('http://localhost:4321/aircrafts');
    return await response.json();
  }

  static async getFlights() {
    const response = await fetch('http://localhost:4321/flights');
    return await response.json();
  }

  static async addFlight({ destination, dt, aircraft_id }) {
    const result = await fetch(
      'http://localhost:4321/flights',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ destination, dt, aircraft_id })
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async editFlight({ flightId, destination, dt, aircraft_id }) {
    const result = await fetch(
      `http://localhost:4321/flights/${flightId}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ destination, dt, aircraft_id })
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async deleteFlight(flightId) {
    const result = await fetch(
      `http://localhost:4321/flights/${flightId}`,
      {
        method: 'DELETE'
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async addBooking({ flightId, full_name }) {
    const result = await fetch(
      `http://localhost:4321/flights/${flightId}/bookings`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ full_name })
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async editBooking({ bookingId, full_name }) {
    const result = await fetch(
      `http://localhost:4321/bookings/${bookingId}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ full_name })
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async deleteBooking(bookingId) {
    const result = await fetch(
      `http://localhost:4321/bookings/${bookingId}`,
      {
        method: 'DELETE'
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }

  static async moveBooking({ bookingId, toFlightId }) {
    const result = await fetch(
      `http://localhost:4321/bookings/${bookingId}/move`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ toFlightId })
      }
    );

    const resultData = await result.json();

    return result.status === 200
      ? resultData
      : Promise.reject(resultData);
  }
}

class App {
  constructor() {
    this.flights = [];
    this.aircrafts = [];
    this.bookings = [];
  }

  showNotification = (message, isError = false) => {
    const notification = document.createElement('div');
    notification.className = `notification ${isError ? 'error' : 'success'}`;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.classList.add('show');
    }, 10);

    setTimeout(() => {
      notification.classList.remove('show');
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  };

  onAddFlightClick = async () => {
    const modal = this.createFlightModal();
    document.body.appendChild(modal);
  };

  createFlightModal = (flight = null) => {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content">
        <h2>${flight ? 'Редактировать рейс' : 'Добавить рейс'}</h2>
        <form id="flight-form">
          <div class="form-group">
            <label>Пункт назначения:</label>
            <input type="text" id="destination" value="${flight ? flight.destination : ''}" required>
          </div>
          <div class="form-group">
            <label>Дата и время вылета:</label>
            <input type="datetime-local" id="dt" value="${flight ? flight.dt.slice(0, 16) : ''}" max="9999-12-31T23:59" required>
          </div>
          <div class="form-group">
            <label>Самолет:</label>
            <select id="aircraft_id" required>
              ${this.aircrafts.map(a => `
                <option value="${a.id}" ${flight && flight.aircraft_id === a.id ? 'selected' : ''}>
                  ${a.name} (вместимость: ${a.capacity})
                </option>
              `).join('')}
            </select>
          </div>
          <div class="modal-buttons">
            <button type="submit" class="btn-primary">${flight ? 'Сохранить' : 'Добавить'}</button>
            <button type="button" class="btn-secondary" id="cancel-btn">Отмена</button>
          </div>
        </form>
      </div>
    `;

    modal.querySelector('#cancel-btn').addEventListener('click', () => modal.remove());

    modal.querySelector('#flight-form').addEventListener('submit', async (e) => {
      e.preventDefault();

      const destination = modal.querySelector('#destination').value;
      const rawDt = modal.querySelector('#dt').value; // YYYY-MM-DDTHH:mm

      const year = parseInt(rawDt.split('-')[0]);
      if (year > 9999) {
        this.showNotification('Год не может быть больше 9999', true);
        return;
      }

      const dt = rawDt.length === 16 ? rawDt + ':00' : rawDt; // Ensure seconds
      const aircraft_id = modal.querySelector('#aircraft_id').value;

      try {
        if (flight) {
          await AppModel.editFlight({ flightId: flight.flight_id, destination, dt, aircraft_id });
          this.showNotification('Рейс успешно обновлен');
        } else {
          await AppModel.addFlight({ destination, dt, aircraft_id });
          this.showNotification('Рейс успешно добавлен');
        }
        modal.remove();
        await this.loadFlights();
      } catch (error) {
        this.showNotification(error.error || 'Произошла ошибка', true);
      }
    });

    return modal;
  };

  loadFlights = async () => {
    const flightsData = await AppModel.getFlights();

    // Обновляем рейсы
    this.flights = flightsData;

    // Обновляем брони
    this.bookings = [];
    flightsData.forEach(flight => {
      if (flight.bookings) {
        flight.bookings.forEach(booking => {
          this.bookings.push({ ...booking, flight_id: flight.flight_id });
        });
      }
    });

    this.renderFlights();
  };

  renderFlights = () => {
    const container = document.querySelector('main');
    const existingFlights = container.querySelectorAll('.flight-card');
    existingFlights.forEach(f => f.remove());

    this.flights.forEach(flight => {
      const flightCard = new Flight({
        flight,
        aircrafts: this.aircrafts,
        bookings: this.bookings,
        onEdit: () => this.onEditFlight(flight),
        onDelete: () => this.onDeleteFlight(flight),
        onAddBooking: () => this.onAddBooking(flight),
        onEditBooking: (booking) => this.onEditBooking(booking),
        onDeleteBooking: (booking) => this.onDeleteBooking(booking),
        onMoveBooking: (booking) => this.onMoveBooking(booking, flight),
        showNotification: this.showNotification
      });

      const addFlightButton = document.getElementById('add-flight-button');
      container.insertBefore(flightCard.render(), addFlightButton);
    });
  };

  onEditFlight = (flight) => {
    const modal = this.createFlightModal(flight);
    document.body.appendChild(modal);
  };

  onDeleteFlight = async (flight) => {
    if (!confirm(`Удалить рейс в ${flight.destination}?`)) return;

    try {
      await AppModel.deleteFlight(flight.flight_id);
      this.showNotification('Рейс успешно удален');
      await this.loadFlights();
    } catch (error) {
      this.showNotification(error.error || 'Произошла ошибка', true);
    }
  };

  onAddBooking = async (flight) => {
    const full_name = prompt('Введите ФИО:');
    if (!full_name) return;

    try {
      await AppModel.addBooking({ flightId: flight.flight_id, full_name });
      this.showNotification('Бронь успешно создана');
      await this.loadFlights();
    } catch (error) {
      this.showNotification(error.error || 'Произошла ошибка', true);
    }
  };

  onEditBooking = async (booking) => {
    const full_name = prompt('Введите новое ФИО:', booking.full_name);
    if (!full_name || full_name === booking.full_name) return;

    try {
      await AppModel.editBooking({ bookingId: booking.booking_id, full_name });
      this.showNotification('ФИО успешно изменено');
      await this.loadFlights();
    } catch (error) {
      this.showNotification(error.error || 'Произошла ошибка', true);
    }
  };

  onDeleteBooking = async (booking) => {
    if (!confirm(`Удалить бронь для ${booking.full_name}?`)) return;

    try {
      await AppModel.deleteBooking(booking.booking_id);
      this.showNotification('Бронь успешно удалена');
      await this.loadFlights();
    } catch (error) {
      this.showNotification(error.error || 'Произошла ошибка', true);
    }
  };

  onMoveBooking = async (booking, currentFlight) => {
    const targetFlights = this.flights.filter(f =>
      f.flight_id !== currentFlight.flight_id && f.destination === currentFlight.destination
    );

    if (targetFlights.length === 0) {
      this.showNotification('Нет доступных рейсов с тем же пунктом назначения', true);
      return;
    }

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
      <div class="modal-content">
        <h2>Перенести бронь</h2>
        <p>Выберите рейс для переноса брони ${booking.full_name}:</p>
        <select id="target-flight">
          ${targetFlights.map(f => {
      const aircraft = this.aircrafts.find(a => a.id === f.aircraft_id);
      const flightBookings = this.bookings.filter(b => b.flight_id === f.flight_id);
      const freeSeats = aircraft.capacity - flightBookings.length;
      return `
              <option value="${f.flight_id}">
                ${f.destination} - ${new Date(f.dt).toLocaleString('ru-RU')}
                (свободно мест: ${freeSeats})
              </option>
            `;
    }).join('')}
        </select>
        <div class="modal-buttons">
          <button type="button" class="btn-primary" id="move-btn">Перенести</button>
          <button type="button" class="btn-secondary" id="cancel-btn">Отмена</button>
        </div>
      </div>
    `;

    modal.querySelector('#cancel-btn').addEventListener('click', () => modal.remove());
    modal.querySelector('#move-btn').addEventListener('click', async () => {
      const toFlightId = modal.querySelector('#target-flight').value;

      try {
        await AppModel.moveBooking({ bookingId: booking.booking_id, toFlightId });
        this.showNotification('Бронь успешно перенесена');
        modal.remove();
        await this.loadFlights();
      } catch (error) {
        this.showNotification(error.error || 'Произошла ошибка', true);
      }
    });

    document.body.appendChild(modal);
  };

  async init() {
    this.aircrafts = await AppModel.getAircrafts();
    const flightsData = await AppModel.getFlights();

    // Собираем все брони из рейсов
    this.bookings = [];
    flightsData.forEach(flight => {
      if (flight.bookings) {
        flight.bookings.forEach(booking => {
          this.bookings.push({ ...booking, flight_id: flight.flight_id });
        });
      }
    });

    await this.loadFlights();

    document.getElementById('add-flight-button').addEventListener('click', this.onAddFlightClick);
  }
}

class Flight {
  constructor({ flight, aircrafts, bookings, onEdit, onDelete, onAddBooking, onEditBooking, onDeleteBooking, onMoveBooking, showNotification }) {
    this.flight = flight;
    this.aircrafts = aircrafts;
    this.bookings = bookings.filter(b => b.flight_id === flight.flight_id);
    this.onEdit = onEdit;
    this.onDelete = onDelete;
    this.onAddBooking = onAddBooking;
    this.onEditBooking = onEditBooking;
    this.onDeleteBooking = onDeleteBooking;
    this.onMoveBooking = onMoveBooking;
    this.showNotification = showNotification;
  }

  render() {
    const aircraft = this.aircrafts.find(a => a.id === this.flight.aircraft_id);
    const freeSeats = aircraft.capacity - this.bookings.length;
    const isFullyBooked = freeSeats === 0;

    const card = document.createElement('div');
    card.className = 'flight-card';
    card.innerHTML = `
      <div class="flight-header">
        <div class="flight-info">
          <h3>${this.flight.destination}</h3>
          <p class="flight-time">${new Date(this.flight.dt).toLocaleString('ru-RU')}</p>
          <p class="flight-aircraft">${aircraft.name}</p>
          <p class="flight-seats ${isFullyBooked ? 'no-seats' : ''}">
            Свободно мест: ${freeSeats} / ${aircraft.capacity}
          </p>
        </div>
        <div class="flight-controls">
          <button type="button" class="btn-icon edit-icon" title="Редактировать"></button>
          <button type="button" class="btn-icon delete-icon" title="Удалить"></button>
        </div>
      </div>
      <div class="bookings-list">
        <h4>Брони:</h4>
        <ul>
          ${this.bookings.map(booking => `
            <li class="booking-item">
              <span>${booking.full_name}</span>
              <div class="booking-controls">
                <button type="button" class="btn-small move-icon" data-id="${booking.booking_id}" title="Перенести на другой рейс"></button>
                <button type="button" class="btn-small edit-icon" data-id="${booking.booking_id}" title="Редактировать"></button>
                <button type="button" class="btn-small delete-icon" data-id="${booking.booking_id}" title="Удалить"></button>
              </div>
            </li>
          `).join('')}
        </ul>
      </div>
      <button type="button" class="btn-primary add-booking-btn" ${isFullyBooked ? 'disabled' : ''}>
        Забронировать билет
      </button>
    `;

    card.querySelector('.flight-controls .edit-icon').addEventListener('click', this.onEdit);
    card.querySelector('.flight-controls .delete-icon').addEventListener('click', this.onDelete);

    const addBookingBtn = card.querySelector('.add-booking-btn');
    if (!isFullyBooked) {
      addBookingBtn.addEventListener('click', this.onAddBooking);
    }

    this.bookings.forEach(booking => {
      const bookingItem = card.querySelector(`.booking-item .edit-icon[data-id="${booking.booking_id}"]`);
      bookingItem.addEventListener('click', () => this.onEditBooking(booking));

      const deleteBtn = card.querySelector(`.booking-item .delete-icon[data-id="${booking.booking_id}"]`);
      deleteBtn.addEventListener('click', () => this.onDeleteBooking(booking));

      const moveBtn = card.querySelector(`.booking-item .move-icon[data-id="${booking.booking_id}"]`);
      moveBtn.addEventListener('click', () => this.onMoveBooking(booking));
    });

    return card;
  }
}
