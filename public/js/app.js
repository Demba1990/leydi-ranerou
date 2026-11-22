(function () {
  // Menu mobile
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('main-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Confirmation avant suppression
  document.querySelectorAll('form[data-confirm]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      if (!window.confirm(form.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  // Galerie photos
  var main = document.getElementById('gallery-main');
  document.querySelectorAll('.thumb').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (main) main.src = btn.getAttribute('data-src');
      document.querySelectorAll('.thumb').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
    });
  });

  // Formulaire d'annonce : période de location affichée seulement pour « À louer »
  var period = document.querySelector('.period-field');
  if (period) {
    var radios = document.querySelectorAll('input[name="transaction_type"]');
    var update = function () {
      var checked = document.querySelector('input[name="transaction_type"]:checked');
      period.classList.toggle('form-hidden', !checked || checked.value !== 'location');
    };
    radios.forEach(function (r) { r.addEventListener('change', update); });
    update();
  }

  // Aperçu des photos avant envoi
  var fileInput = document.querySelector('input[type="file"][name="photos"]');
  var preview = document.querySelector('.photo-preview');
  if (fileInput && preview) {
    fileInput.addEventListener('change', function () {
      preview.innerHTML = '';
      var max = parseInt(fileInput.getAttribute('data-max'), 10) || 8;
      if (fileInput.files.length > max) {
        alert('Vous pouvez ajouter au maximum ' + max + ' photos.');
        fileInput.value = '';
        return;
      }
      Array.prototype.forEach.call(fileInput.files, function (f) {
        if (f.size > 5 * 1024 * 1024) {
          alert('La photo « ' + f.name + ' » dépasse 5 Mo.');
        }
        var img = document.createElement('img');
        img.alt = '';
        img.src = URL.createObjectURL(f);
        preview.appendChild(img);
      });
    });
  }
})();
