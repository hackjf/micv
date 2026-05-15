'use strict';

/* ============================================================
   DB – Capa de datos sobre localStorage
   ============================================================ */
const DB = (() => {
  const PREFIX = 'sos_v1_';

  const get = key => {
    try { return JSON.parse(localStorage.getItem(PREFIX + key)); }
    catch(e) { return null; }
  };
  const set = (key, val) => localStorage.setItem(PREFIX + key, JSON.stringify(val));

  const uuid = () =>
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });

  const hashPwd = p => btoa(unescape(encodeURIComponent(p + '__sos__')));

  /* ---- Constantes de dominio ---- */
  const ROLES = {
    admin:          'Administrador',
    aux_cliente:    'Aux. Servicio al Cliente',
    tecnico_lider:  'Técnico Líder',
    tecnico:        'Técnico',
  };

  const STATUSES = {
    recibida:            { label: 'Recibida',          color: 'info' },
    asignada:            { label: 'Asignada',           color: 'purple' },
    en_diagnostico:      { label: 'En diagnóstico',     color: 'warning' },
    en_reparacion:       { label: 'En reparación',      color: 'orange' },
    esperando_repuestos: { label: 'Esp. repuestos',     color: 'amber' },
    completada:          { label: 'Completada',          color: 'success' },
    entregada:           { label: 'Entregada',           color: 'teal' },
    cancelada:           { label: 'Cancelada',           color: 'danger' },
  };

  const PRIORITIES = {
    baja:    { label: 'Baja',    color: 'muted' },
    normal:  { label: 'Normal',  color: 'info' },
    alta:    { label: 'Alta',    color: 'warning' },
    urgente: { label: 'Urgente', color: 'danger' },
  };

  const DEVICE_TYPES = {
    celular:    'Celular / Smartphone',
    laptop:     'Laptop / Portátil',
    tablet:     'Tablet',
    computador: 'Computador de escritorio',
    impresora:  'Impresora',
    consola:    'Consola de videojuegos',
    televisor:  'Televisor / Monitor',
    otro:       'Otro',
  };

  /* ---- Datos semilla ---- */
  function seed() {
    const now    = new Date();
    const ago    = d => new Date(now - d * 86400000).toISOString();
    const future = d => new Date(now.getTime() + d * 86400000).toISOString();

    const users = [
      { id:'u001', username:'admin',  password:hashPwd('admin123'), name:'Super Administrador', role:'admin',         email:'admin@sos.com',  phone:'300-000-0001', active:true,  createdAt:ago(30) },
      { id:'u002', username:'maria',  password:hashPwd('aux123'),   name:'María García',         role:'aux_cliente',   email:'maria@sos.com',  phone:'300-000-0002', active:true,  createdAt:ago(25) },
      { id:'u003', username:'carlos', password:hashPwd('lider123'), name:'Carlos Ruiz',          role:'tecnico_lider', email:'carlos@sos.com', phone:'300-000-0003', active:true,  createdAt:ago(20) },
      { id:'u004', username:'juan',   password:hashPwd('tec123'),   name:'Juan López',           role:'tecnico',       email:'juan@sos.com',   phone:'300-000-0004', active:true,  createdAt:ago(20) },
      { id:'u005', username:'pedro',  password:hashPwd('tec123'),   name:'Pedro Martínez',       role:'tecnico',       email:'pedro@sos.com',  phone:'300-000-0005', active:true,  createdAt:ago(18) },
      { id:'u006', username:'laura',  password:hashPwd('tec123'),   name:'Laura Torres',         role:'tecnico',       email:'laura@sos.com',  phone:'300-000-0006', active:false, createdAt:ago(15) },
    ];

    const h = (id, type, authorId, content, prev, next, date) => ({ id, type, authorId, content, previousStatus: prev, newStatus: next, createdAt: date });

    const orders = [
      {
        id:'OS-2026-0001', clientName:'Ana Pérez', clientId:'52456789', clientPhone:'310-111-2222', clientEmail:'ana@email.com',
        deviceType:'celular', deviceBrand:'Samsung', deviceModel:'Galaxy S21', serialNumber:'SN123456',
        problemDescription:'La pantalla no enciende después de una caída. Tiene fisura en la esquina superior derecha.',
        accessories:'Cargador original, estuche protector',
        status:'en_reparacion', priority:'alta',
        createdBy:'u002', assignedTo:'u004', assignedBy:'u003',
        estimatedCost:250000, finalCost:null,
        createdAt:ago(3), updatedAt:ago(1), estimatedDelivery:future(2), completedAt:null, deliveredAt:null,
        history:[
          h(uuid(),'created','u002','Orden de servicio creada.',null,'recibida',ago(3)),
          h(uuid(),'status_change','u003','Orden asignada al técnico Juan López.','recibida','asignada',ago(2)),
          h(uuid(),'status_change','u004','Se inició la reparación. Pantalla dañada confirmada. Se solicita repuesto.','asignada','en_reparacion',ago(1)),
        ],
      },
      {
        id:'OS-2026-0002', clientName:'Roberto Silva', clientId:'80123456', clientPhone:'320-333-4444', clientEmail:'roberto@email.com',
        deviceType:'laptop', deviceBrand:'HP', deviceModel:'Pavilion 15', serialNumber:'LP789012',
        problemDescription:'La batería no carga. El adaptador se siente demasiado caliente al tacto.',
        accessories:'Cargador original HP',
        status:'recibida', priority:'normal',
        createdBy:'u002', assignedTo:null, assignedBy:null,
        estimatedCost:null, finalCost:null,
        createdAt:ago(1), updatedAt:ago(1), estimatedDelivery:null, completedAt:null, deliveredAt:null,
        history:[ h(uuid(),'created','u002','Orden de servicio creada.',null,'recibida',ago(1)) ],
      },
      {
        id:'OS-2026-0003', clientName:'Lucía Mendoza', clientId:'45678901', clientPhone:'315-555-6666', clientEmail:'lucia@email.com',
        deviceType:'celular', deviceBrand:'Apple', deviceModel:'iPhone 13', serialNumber:'IP345678',
        problemDescription:'Botón de encendido no responde. Pantalla con línea horizontal persistente.',
        accessories:'Sin accesorios',
        status:'completada', priority:'urgente',
        createdBy:'u002', assignedTo:'u005', assignedBy:'u003',
        estimatedCost:380000, finalCost:350000,
        createdAt:ago(7), updatedAt:ago(0.5), estimatedDelivery:ago(1), completedAt:ago(0.5), deliveredAt:null,
        history:[
          h(uuid(),'created','u002','Orden creada con prioridad urgente.',null,'recibida',ago(7)),
          h(uuid(),'status_change','u003','Asignada a Pedro Martínez.','recibida','asignada',ago(6)),
          h(uuid(),'status_change','u005','Iniciando diagnóstico completo.','asignada','en_diagnostico',ago(5)),
          h(uuid(),'status_change','u005','Pantalla y botón reemplazados.','en_diagnostico','en_reparacion',ago(3)),
          h(uuid(),'note','u003','Cliente informado. Aprobó costo final de $350.000.',null,null,ago(2)),
          h(uuid(),'status_change','u005','Reparación completada exitosamente.','en_reparacion','completada',ago(0.5)),
        ],
      },
      {
        id:'OS-2026-0004', clientName:'Miguel Castro', clientId:'71234567', clientPhone:'318-777-8888', clientEmail:'miguel@email.com',
        deviceType:'laptop', deviceBrand:'Lenovo', deviceModel:'IdeaPad 3', serialNumber:'LN456789',
        problemDescription:'Computador reinicia aleatoriamente y muestra pantalla azul. Posible falla de RAM o disco.',
        accessories:'Cargador, maletín',
        status:'en_diagnostico', priority:'alta',
        createdBy:'u002', assignedTo:'u004', assignedBy:'u003',
        estimatedCost:null, finalCost:null,
        createdAt:ago(2), updatedAt:ago(0.2), estimatedDelivery:future(3), completedAt:null, deliveredAt:null,
        history:[
          h(uuid(),'created','u002','Orden creada.',null,'recibida',ago(2)),
          h(uuid(),'status_change','u003','Asignado a Juan López.','recibida','asignada',ago(1.5)),
          h(uuid(),'status_change','u004','Iniciando diagnóstico. Pruebas de memoria en curso.','asignada','en_diagnostico',ago(0.2)),
        ],
      },
      {
        id:'OS-2026-0005', clientName:'Carmen Vega', clientId:'38901234', clientPhone:'312-444-5555', clientEmail:'carmen@email.com',
        deviceType:'tablet', deviceBrand:'Samsung', deviceModel:'Galaxy Tab A7', serialNumber:'TA678901',
        problemDescription:'Pantalla táctil no responde en la mitad derecha. El equipo enciende normalmente.',
        accessories:'Cargador USB-C',
        status:'esperando_repuestos', priority:'normal',
        createdBy:'u002', assignedTo:'u005', assignedBy:'u003',
        estimatedCost:180000, finalCost:null,
        createdAt:ago(5), updatedAt:ago(1), estimatedDelivery:future(5), completedAt:null, deliveredAt:null,
        history:[
          h(uuid(),'created','u002','Orden creada.',null,'recibida',ago(5)),
          h(uuid(),'status_change','u003','Asignado a Pedro Martínez.','recibida','asignada',ago(4)),
          h(uuid(),'status_change','u005','Digitizador dañado. Se solicita repuesto al proveedor.','asignada','en_diagnostico',ago(3)),
          h(uuid(),'status_change','u005','Esperando repuesto. ETA 5 días hábiles.','en_diagnostico','esperando_repuestos',ago(1)),
        ],
      },
      {
        id:'OS-2026-0006', clientName:'Fernando Díaz', clientId:'19876543', clientPhone:'311-222-3333', clientEmail:'fdiaz@email.com',
        deviceType:'computador', deviceBrand:'Dell', deviceModel:'OptiPlex 3070', serialNumber:'DL123789',
        problemDescription:'No enciende. Se escucha un click al presionar el botón de encendido pero nada más.',
        accessories:'Cable de poder, teclado, mouse',
        status:'entregada', priority:'baja',
        createdBy:'u002', assignedTo:'u004', assignedBy:'u003',
        estimatedCost:120000, finalCost:95000,
        createdAt:ago(14), updatedAt:ago(2), estimatedDelivery:ago(3), completedAt:ago(4), deliveredAt:ago(2),
        history:[
          h(uuid(),'created','u002','Orden creada.',null,'recibida',ago(14)),
          h(uuid(),'status_change','u003','Asignado a Juan López.','recibida','asignada',ago(13)),
          h(uuid(),'status_change','u004','Fuente de poder dañada. Se reemplaza.','asignada','en_reparacion',ago(12)),
          h(uuid(),'status_change','u004','Reparación completada. Equipo funciona correctamente.','en_reparacion','completada',ago(4)),
          h(uuid(),'status_change','u002','Equipo entregado al cliente.','completada','entregada',ago(2)),
        ],
      },
    ];

    set('users', users);
    set('orders', orders);
    set('order_counter', 6);
    set('initialized', true);
  }

  function init() {
    if (!get('initialized')) seed();
  }

  /* ---- Módulo de usuarios ---- */
  const Users = {
    getAll:         ()   => get('users') || [],
    getById:        id   => (get('users') || []).find(u => u.id === id) || null,
    getByUsername:  usr  => (get('users') || []).find(u => u.username === usr) || null,
    getActive:      ()   => (get('users') || []).filter(u => u.active),
    getByRole:      role => (get('users') || []).filter(u => u.role === role && u.active),
    getTechnicians: ()   => (get('users') || []).filter(u => (u.role === 'tecnico' || u.role === 'tecnico_lider') && u.active),

    authenticate(username, password) {
      const user = this.getByUsername(username);
      if (!user || !user.active) return null;
      return user.password === hashPwd(password) ? user : null;
    },

    save(user) {
      const users = get('users') || [];
      const idx = users.findIndex(u => u.id === user.id);
      if (idx >= 0) users[idx] = user; else users.push(user);
      set('users', users);
      return user;
    },

    nextId() {
      const nums = (get('users') || []).map(u => parseInt(u.id.replace('u', ''))).filter(n => !isNaN(n));
      return 'u' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
    },
  };

  /* ---- Módulo de órdenes ---- */
  const Orders = {
    getAll:  ()  => get('orders') || [],
    getById: id  => (get('orders') || []).find(o => o.id === id) || null,

    nextId() {
      const c = ((get('order_counter') || 0) + 1);
      set('order_counter', c);
      return `OS-${new Date().getFullYear()}-${String(c).padStart(4, '0')}`;
    },

    save(order) {
      const orders = get('orders') || [];
      const idx = orders.findIndex(o => o.id === order.id);
      if (idx >= 0) orders[idx] = order; else orders.push(order);
      set('orders', orders);
      return order;
    },

    filter(criteria = {}) {
      let orders = this.getAll();
      if (criteria.status)     orders = orders.filter(o => o.status === criteria.status);
      if (criteria.priority)   orders = orders.filter(o => o.priority === criteria.priority);
      if (criteria.assignedTo) orders = orders.filter(o => o.assignedTo === criteria.assignedTo);
      if (criteria.onlyMine && criteria.userId) {
        orders = orders.filter(o => o.assignedTo === criteria.userId);
      }
      if (criteria.search) {
        const s = criteria.search.toLowerCase();
        orders = orders.filter(o =>
          o.id.toLowerCase().includes(s) ||
          o.clientName.toLowerCase().includes(s) ||
          (o.clientPhone || '').includes(s) ||
          o.deviceBrand.toLowerCase().includes(s) ||
          (o.deviceModel || '').toLowerCase().includes(s) ||
          o.problemDescription.toLowerCase().includes(s)
        );
      }
      return orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    getStats() {
      const orders = this.getAll();
      const stats  = {};
      Object.keys(STATUSES).forEach(s => { stats[s] = 0; });
      orders.forEach(o => { if (stats[o.status] !== undefined) stats[o.status]++; });
      stats.total      = orders.length;
      stats.unassigned = orders.filter(o => !o.assignedTo && o.status === 'recibida').length;
      stats.urgent     = orders.filter(o => o.priority === 'urgente' && !['entregada', 'cancelada'].includes(o.status)).length;
      return stats;
    },
  };

  return { init, uuid, hashPwd, ROLES, STATUSES, PRIORITIES, DEVICE_TYPES, Users, Orders };
})();
