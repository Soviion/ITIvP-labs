// Изменение личного дела без потерянных правок. У схемы MedicalCard включён optimisticConcurrency: если между чтением
// и сохранением документ изменил кто-то другой, save() бросает VersionError. Тогда читаем свежую версию и повторяем
// изменение на ней, поэтому номер направления и проверка «по этой записи приём уже есть» считаются по актуальным данным.

const ATTEMPTS = 10;

// load() → документ или null; mutate(card) меняет его (вернёт false, если сохранять нечего)
async function updateCardSafely(load, mutate, saveOptions) {
  for (let attempt = 1; ; attempt += 1) {
    const card = await load();
    if (!card) return null;
    if ((await mutate(card)) === false) return card;
    try {
      await card.save(saveOptions);
      return card;
    } catch (err) {
      if (err.name !== 'VersionError' || attempt >= ATTEMPTS) throw err;
      // небольшая случайная пауза, чтобы столкнувшиеся запросы не повторялись одновременно
      await new Promise((resolve) => { setTimeout(resolve, Math.random() * 20 * attempt); });
    }
  }
}

module.exports = { updateCardSafely };
