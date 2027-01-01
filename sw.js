/* Drive2 Mutuals — GitHub Pages: финальный SW-самоочистка.
   Задача: гарантированно сбросить кэш старого приложения и перестать контролировать страницы.
   Новый домен: https://d2-m.ru */

self.addEventListener('install', function (e) {
  /* Ничего не кэшируем — сразу встаём в строй */
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil((function () {
    /* 1) Удаляем ВСЕ кэши, какие найдутся */
    return caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return caches.delete(k); }));
    }).then(function () {
      /* 2) Снимаем собственную регистрацию — следующие загрузки пойдут без SW */
      return self.registration.unregister();
    }).then(function () {
      /* 3) Перезагружаем открытые вкладки, чтобы вместо старого приложения показалась заглушка */
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
        clients.forEach(function (client) {
          try {
            if (client.navigate) client.navigate(client.url);
          } catch (err) { /* вкладка не может быть перезагружена — просто игнорируем */ }
        });
      });
    });
  })());
});

/* fetch намеренно не перехватываем: все запросы идут напрямую в сеть (SW используется только для миграции) */
