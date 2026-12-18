Build a booking website for "Puifai", my one-person dog and cat bathing and grooming shop. Requirements:

Services (show price and duration to customers):
- Small-dog bath: 350 THB, 45 min
- Cat bath: 450 THB, 60 min
- Bath and haircut: 650 THB, 90 min
- Soft-coat spa: 800 THB, 120 min

Scheduling rules:
- Open Tuesday to Sunday, 10:00-19:00; closed every Monday. A booking must end by 19:00.
- One groomer, so bookings can never overlap. A service blocks every slot its duration
  covers (a 90-minute booking at 10:00 blocks 10:30 and 11:00 on a 30-minute grid).
- Times in the past cannot be booked.

Booking flow:
- Customer picks a service, a day and a free time, then enters their name, phone and the pet's name.
- Phone: Thai mobile, 10 digits starting with 0. Show a clear inline error when invalid;
  name and pet name are required too.
- After booking, show a confirmation with service, date, time, price and the pet's name.

Owner page:
- Lists upcoming bookings grouped by day.
- Protected by a 4-digit PIN; customers must never see other customers' bookings.
- The owner can cancel a booking, which frees its time again.

Other:
- Bookings persist across page reloads and browser restarts.
- Mobile-first, responsive layout; most customers book from their phones. Cute, pastel look.
- Plain HTML, CSS and JavaScript that runs by opening index.html: no build step, no server,
  no dependencies. Store data in localStorage.
- Keep the scheduling logic in its own module and cover it with tests (overlap, Monday,
  closing time, past times, phone validation).
