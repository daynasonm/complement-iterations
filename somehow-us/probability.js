export function yearFraction(date) {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  return year + (date.getTime() - start) / (Date.UTC(year + 1, 0, 1) - start);
}

function checkPerson(person, today) {
  if (!Number.isInteger(person.birthYear) || person.birthYear < 1900 || person.birthYear > today) throw new Error('Enter a valid birth year.');
  if (!Array.isArray(person.history) || !person.history.length) throw new Error('Add your city history.');
  const history = [...person.history].sort((a, b) => a.from - b.from);
  for (let i = 0; i < history.length; i++) {
    const city = history[i];
    if (!city.id || !Number.isFinite(city.population) || city.population <= 1) throw new Error('Choose a city with population data.');
    if (!Number.isFinite(city.from) || !Number.isFinite(city.to) || city.from < person.birthYear || city.to > today + 0.00001 || city.to <= city.from) throw new Error('Check the years in each city.');
    if (i && city.from < history[i - 1].to) throw new Error('City periods for one person cannot overlap.');
  }
  return history;
}

export function calculateOdds({ you, them, meeting, assumptions }, now = new Date()) {
  const date = new Date(`${meeting.date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meeting.date) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== meeting.date || date > now) throw new Error('Choose a valid meeting date in the past or today.');
  if (!meeting.id || !Number.isFinite(meeting.population) || meeting.population <= 1) throw new Error('Choose your meeting city.');
  const today = yearFraction(now);
  const cutoff = yearFraction(date);
  const youHistory = checkPerson(you, today);
  const themHistory = checkPerson(them, today);
  const { contactsPerYear, datesPerYear, lastingMatchPercent, eligiblePoolPercent } = assumptions;
  if (![contactsPerYear, datesPerYear, lastingMatchPercent, eligiblePoolPercent].every(Number.isFinite) || contactsPerYear < 0 || contactsPerYear > 10000 || datesPerYear < 0 || datesPerYear > 1000 || lastingMatchPercent < 0 || lastingMatchPercent > 100 || eligiblePoolPercent <= 0 || eligiblePoolPercent > 100) throw new Error('Check the model assumptions.');

  let sharedYears = 0;
  for (const a of youHistory) {
    for (const b of themHistory) {
      if (a.id === meeting.id && b.id === meeting.id) sharedYears += Math.max(0, Math.min(a.to, b.to, cutoff) - Math.max(a.from, b.from));
    }
  }
  // This conditions on the two entered paths; it does not estimate the chance of making those moves.
  const meetingProbability = sharedYears > 0 ? Math.max(0, -Math.expm1(-2 * contactsPerYear * sharedYears / (meeting.population - 1))) : null;

  function lastingLove(person, history) {
    const cities = new Map();
    for (const city of history) {
      const years = Math.max(0, Math.min(city.to, cutoff) - Math.max(city.from, person.birthYear + 18));
      if (!years) continue;
      const previous = cities.get(city.id);
      cities.set(city.id, { years: (previous?.years || 0) + years, population: city.population });
    }
    let distinctDates = 0;
    let datingYears = 0;
    let logNoLastingMatch = 0;
    for (const city of cities.values()) {
      const pool = Math.max(1, Math.floor((city.population - 1) * eligiblePoolPercent / 100));
      // Poisson dating encounters give independent arrival counts per person in the local pool.
      const encounterProbability = -Math.expm1(-datesPerYear * city.years / pool);
      distinctDates += pool * encounterProbability;
      logNoLastingMatch += pool * Math.log1p(-lastingMatchPercent / 100 * encounterProbability);
      datingYears += city.years;
    }
    return { probability: Math.max(0, -Math.expm1(logNoLastingMatch)), distinctDates, datingYears, cities: cities.size };
  }
  return { meetingProbability, sharedYears, you: lastingLove(you, youHistory), them: lastingLove(them, themHistory) };
}
