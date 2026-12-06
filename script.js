document.addEventListener('DOMContentLoaded', () => {
  // Navbar estado scrolled
  const navbar = document.querySelector('.navbar');
  const onScroll = () => {
    if (!navbar) return;
    navbar.classList.toggle('is-scrolled', window.scrollY > 24);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Menú móvil accesible
  const mobileMenu = document.getElementById('mobile-menu');
  const navDesktop = document.getElementById('nav-desktop');
  const navItems = document.querySelectorAll('.nav-links a, .nav-actions a');

  if (mobileMenu && navDesktop) {
    mobileMenu.addEventListener('click', () => {
      const isOpen = mobileMenu.classList.toggle('is-active');
      navDesktop.classList.toggle('active');
      mobileMenu.setAttribute('aria-expanded', String(isOpen));
    });

    navItems.forEach((item) => {
      item.addEventListener('click', () => {
        mobileMenu.classList.remove('is-active');
        navDesktop.classList.remove('active');
        mobileMenu.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Banner de Cookies (Ley 21.719) + Google Consent Mode v2
  const cookieBanner = document.getElementById('cookie-banner');
  const acceptCookiesBtn = document.getElementById('accept-cookies');

  if (cookieBanner && !localStorage.getItem('gcoCookiesAccepted')) {
    cookieBanner.style.display = 'flex';
    document.body.classList.add('cookie-banner-visible');
  }

  if (acceptCookiesBtn && cookieBanner) {
    acceptCookiesBtn.addEventListener('click', () => {
      localStorage.setItem('gcoCookiesAccepted', 'true');
      cookieBanner.style.display = 'none';
      document.body.classList.remove('cookie-banner-visible');
      if (typeof gtag === 'function') {
        gtag('consent', 'update', {
          analytics_storage: 'granted'
        });
      }
    });
  }

  // Visor real de capturas de GCO App y Rondas Operativas
  const appSlides = {
    ronda: {
      src: 'img/app/ronda-showcase-hero.jpg',
      alt: 'Informe real de Ronda Operativa generado con GCO App en terreno',
      caption: 'Captura real: Informe de Ronda Operativa con fotografías en terreno, estado por recinto y hallazgos inmediatos.'
    },
    resumen: {
      src: 'img/app/gco-app-blog-cover.jpg',
      alt: 'Pantallas reales de GCO App en celular para directorio, ficha QR e incidencias',
      caption: 'Pantallas reales: Directorio del edificio, ficha técnica de equipo por código QR y reporte rápido de incidencias.'
    },
    ficha: {
      src: 'img/app/ficha-equipo-qr.png',
      alt: 'Ficha individual de equipo con semáforo QR e historial en GCO App',
      caption: 'Captura real: Ficha individual de equipo (#ASC-A1) con semáforo de mantención, historial e incidencias activas.'
    },
    directorio: {
      src: 'img/app/directorio-equipos.png',
      alt: 'Directorio de equipos críticos y estado en tiempo real en GCO App',
      caption: 'Captura real: Panel de equipos del edificio con filtro por estado operativo, en observación y alerta.'
    }
  };

  const appTabs = document.querySelectorAll('.segmented-tab[data-app-slide]');
  const showcaseImg = document.getElementById('app-showcase-img');
  const showcaseCaption = document.getElementById('app-showcase-caption');

  if (appTabs.length && showcaseImg && showcaseCaption) {
    appTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const slide = appSlides[tab.dataset.appSlide];
        if (!slide) return;

        appTabs.forEach((other) => {
          other.setAttribute('aria-selected', String(other === tab));
        });

        showcaseImg.src = slide.src;
        showcaseImg.alt = slide.alt;
        showcaseCaption.textContent = slide.caption;
      });
    });
  }

  // Simulador de Morosidad
  const simUnidades = document.getElementById('sim-unidades');
  const simGgcc = document.getElementById('sim-ggcc');
  const simMorosidad = document.getElementById('sim-morosidad');
  const simRecuperacion = document.getElementById('sim-recuperacion');

  if (simUnidades && simGgcc && simMorosidad && simRecuperacion) {
    const valUnidades = document.getElementById('val-unidades');
    const valGgcc = document.getElementById('val-ggcc');
    const valMorosidad = document.getElementById('val-morosidad');
    const valRecuperacion = document.getElementById('val-recuperacion');

    const resMensual = document.getElementById('res-mensual');
    const resAnual = document.getElementById('res-anual');
    const resRecuperable = document.getElementById('res-recuperable');
    const resEquivalencia = document.getElementById('res-equivalencia');
    const simWhatsappLink = document.getElementById('sim-whatsapp-link');

    const formatCLP = (num) => new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0
    }).format(Math.round(num));

    const actualizarSimulador = () => {
      const unidades = Number(simUnidades.value);
      const ggcc = Number(simGgcc.value);
      const morosidadPct = Number(simMorosidad.value) / 100;
      const recuperacionPct = Number(simRecuperacion.value) / 100;

      const facturacionMensual = unidades * ggcc;
      const deudaMensual = facturacionMensual * morosidadPct;
      const deudaAnual = deudaMensual * 12;
      const recuperableAnual = deudaAnual * recuperacionPct;
      const mesesGgcc = facturacionMensual > 0 ? (recuperableAnual / facturacionMensual) : 0;

      if (valUnidades) valUnidades.textContent = `${unidades} unidades`;
      if (valGgcc) valGgcc.textContent = formatCLP(ggcc);
      if (valMorosidad) valMorosidad.textContent = `${simMorosidad.value}%`;
      if (valRecuperacion) valRecuperacion.textContent = `${simRecuperacion.value}%`;

      if (resMensual) resMensual.textContent = formatCLP(deudaMensual);
      if (resAnual) resAnual.textContent = `Equivale a ${formatCLP(deudaAnual)} sin ingresar al año`;
      if (resRecuperable) resRecuperable.textContent = formatCLP(recuperableAnual);
      if (resEquivalencia) {
        resEquivalencia.textContent = `Equivale a aprox. ${mesesGgcc.toFixed(1).replace('.', ',')} meses de gasto común total.`;
      }

      if (simWhatsappLink) {
        const textoWa = `Hola GCO, simulé la morosidad de mi comunidad (${unidades} unidades, GGCC promedio ${formatCLP(ggcc)}, morosidad ${simMorosidad.value}%) y me gustaría agendar el diagnóstico de 25 min sin costo.`;
        simWhatsappLink.href = `https://wa.me/56989249132?text=${encodeURIComponent(textoWa)}`;
      }
    };

    [simUnidades, simGgcc, simMorosidad, simRecuperacion].forEach((input) => {
      input.addEventListener('input', actualizarSimulador);
    });

    actualizarSimulador();
  }
});
