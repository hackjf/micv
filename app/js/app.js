'use strict';

/* ============================================================
   AUTH – Sesión y permisos
   ============================================================ */
const Auth = (() => {
  let currentUser = null;

  function init() {
    const saved = sessionStorage.getItem('sos_session');
    if (saved) currentUser = JSON.parse(saved);
    return currentUser;
  }

  function login(username, password) {
    const user = DB.Users.authenticate(username, password);
    if (user) {
      currentUser = user;
      sessionStorage.setItem('sos_session', JSON.stringify(user));
    }
    return user;
  }

  function logout() {
    currentUser = null;
    sessionStorage.removeItem('sos_session');
  }

  function getUser() { return currentUser; }
  function getRole() { return currentUser ? currentUser.role : null; }

  const PERMISSIONS = {
    create_order:    ['admin', 'aux_cliente'],
    view_all_orders: ['admin', 'aux_cliente', 'tecnico_lider'],
    assign_order:    ['admin', 'tecnico_lider'],
    update_status:   ['admin', 'tecnico_lider', 'tecnico'],
    add_note:        ['admin', 'aux_cliente', 'tecnico_lider', 'tecnico'],
    set_cost:        ['admin', 'tecnico_lider'],
    deliver_order:   ['admin', 'aux_cliente'],
    cancel_order:    ['admin', 'aux_cliente'],
    manage_users:    ['admin'],
    view_reports:    ['admin', 'tecnico_lider'],
  };

  function can(action) {
    if (!currentUser) return false;
    return (PERMISSIONS[action] || []).includes(currentUser.role);
  }

  function hasRole(...roles) {
    return currentUser && roles.includes(currentUser.role);
  }

  return { init, login, logout, getUser, getRole, can, hasRole };
})();

/* ============================================================
   UI – Utilidades de interfaz
   ============================================================ */
const UI = (() => {
  /* ---- Toasts ---- */
  function toast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ'}</span><span>${message}</span>`;
    container.appendChild(el);
    setTimeout(() => el.classList.add('show'), 10);
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  /* ---- Modal ---- */
  function showModal(title, bodyHTML, footerHTML = '', large = false) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHTML;
    document.getElementById('modal-footer').innerHTML = footerHTML;
    const box = document.getElementById('modal-box');
    box.classList.toggle('modal-lg', large);
    document.getElementById('modal-overlay').classList.remove('hidden');
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
  }

  function confirm(message, onConfirm, danger = true) {
    showModal(
      'Confirmar acción',
      `<p style="margin-bottom:.5rem">${message}</p>`,
      `<button class="btn btn-secondary" onclick="UI.closeModal()">Cancelar</button>
       <button class="btn btn-${danger ? 'danger' : 'primary'}" id="modal-confirm-btn">Confirmar</button>`
    );
    document.getElementById('modal-confirm-btn').onclick = () => {
      closeModal();
      onConfirm();
    };
  }

  /* ---- Formato ---- */
  function formatDate(iso, includeTime = false) {
    if (!iso) return '—';
    const d = new Date(iso);
    const opts = { day: '2-digit', month: '2-digit', year: 'numeric' };
    if (includeTime) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
    return d.toLocaleDateString('es-CO', opts);
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso);
    const m = Math.floor(diff / 60000);
    const h = Math.floor(diff / 3600000);
    const d = Math.floor(diff / 86400000);
    if (m < 1)  return 'hace un momento';
    if (m < 60) return `hace ${m} min`;
    if (h < 24) return `hace ${h}h`;
    if (d < 7)  return `hace ${d} día${d > 1 ? 's' : ''}`;
    return formatDate(iso);
  }

  function formatCurrency(amount) {
    if (amount == null || amount === '') return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(amount);
  }

  /* ---- Badges ---- */
  function statusBadge(status) {
    const s = DB.STATUSES[status];
    return s ? `<span class="badge badge-${s.color}">${s.label}</span>` : `<span class="badge">${status}</span>`;
  }

  function priorityBadge(priority) {
    const p = DB.PRIORITIES[priority];
    return p ? `<span class="badge badge-${p.color}">${p.label}</span>` : `<span class="badge">${priority}</span>`;
  }

  function roleBadge(role) {
    return `<span class="badge badge-role-${role}">${DB.ROLES[role] || role}</span>`;
  }

  function initials(name) {
    return (name || '?').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
  }

  function userName(userId) {
    const u = DB.Users.getById(userId);
    return u ? u.name : '—';
  }

  /* ---- Poblar select de técnicos ---- */
  function populateTechSelect(selectEl, selectedId = null, includeLeader = true) {
    const techs = includeLeader ? DB.Users.getTechnicians() : DB.Users.getByRole('tecnico');
    selectEl.innerHTML = '<option value="">Sin asignar</option>';
    techs.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = `${t.name} (${DB.ROLES[t.role]})`;
      if (t.id === selectedId) opt.selected = true;
      selectEl.appendChild(opt);
    });
  }

  return { toast, showModal, closeModal, confirm, formatDate, timeAgo, formatCurrency, statusBadge, priorityBadge, roleBadge, initials, userName, populateTechSelect };
})();

/* ============================================================
   ROUTER – Navegación SPA
   ============================================================ */
const Router = (() => {
  const VIEW_TITLES = {
    'dashboard':    'Dashboard',
    'orders':       'Órdenes de Servicio',
    'order-form':   'Nueva Orden',
    'order-detail': 'Detalle de Orden',
    'users':        'Gestión de Usuarios',
    'reports':      'Reportes',
  };

  let currentView = null;

  function navigate(viewName, params = {}) {
    // ocultar todas las vistas
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));

    const el = document.getElementById(`view-${viewName}`);
    if (el) el.classList.add('active');

    document.getElementById('page-title').textContent = VIEW_TITLES[viewName] || viewName;

    // marcar nav activo
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.view === viewName);
    });

    currentView = viewName;

    // llamar al renderizador del módulo correspondiente
    switch (viewName) {
      case 'dashboard':    Dashboard.render(); break;
      case 'orders':       OrdersModule.renderList(params); break;
      case 'order-form':   OrdersModule.renderForm(params); break;
      case 'order-detail': OrdersModule.renderDetail(params.id); break;
      case 'users':        UsersModule.render(); break;
      case 'reports':      ReportsModule.render(); break;
    }
  }

  function getCurrent() { return currentView; }

  return { navigate, getCurrent };
})();

/* ============================================================
   DASHBOARD
   ============================================================ */
const Dashboard = (() => {
  function render() {
    const user  = Auth.getUser();
    const stats = DB.Orders.getStats();
    const role  = user.role;

    let html = `
      <div class="dashboard-welcome">
        <div>
          <h2>Bienvenido, ${user.name.split(' ')[0]} 👋</h2>
          <p>Hoy es ${new Date().toLocaleDateString('es-CO', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}</p>
        </div>
        ${UI.roleBadge(role)}
      </div>`;

    /* ---- Tarjetas de estadísticas según rol ---- */
    if (Auth.hasRole('admin', 'aux_cliente', 'tecnico_lider')) {
      html += `<div class="stats-grid">
        <div class="stat-card blue">
          <div class="stat-label">Total órdenes</div>
          <div class="stat-value">${stats.total}</div>
          <div class="stat-sub">En el sistema</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">Sin asignar</div>
          <div class="stat-value">${stats.unassigned}</div>
          <div class="stat-sub">Requieren atención</div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">Urgentes</div>
          <div class="stat-value">${stats.urgent}</div>
          <div class="stat-sub">Alta prioridad activas</div>
        </div>
        <div class="stat-card purple">
          <div class="stat-label">En proceso</div>
          <div class="stat-value">${stats.en_diagnostico + stats.en_reparacion + stats.esperando_repuestos}</div>
          <div class="stat-sub">En taller</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">Completadas</div>
          <div class="stat-value">${stats.completada}</div>
          <div class="stat-sub">Listas para entrega</div>
        </div>
        <div class="stat-card teal">
          <div class="stat-label">Entregadas</div>
          <div class="stat-value">${stats.entregada}</div>
          <div class="stat-sub">Cerradas</div>
        </div>
      </div>`;
    } else {
      // Técnico — solo sus órdenes
      const myOrders = DB.Orders.filter({ onlyMine: true, userId: user.id });
      const myActive = myOrders.filter(o => !['completada','entregada','cancelada'].includes(o.status));
      html += `<div class="stats-grid">
        <div class="stat-card blue">
          <div class="stat-label">Mis órdenes</div>
          <div class="stat-value">${myOrders.length}</div>
          <div class="stat-sub">Total asignadas</div>
        </div>
        <div class="stat-card yellow">
          <div class="stat-label">Activas</div>
          <div class="stat-value">${myActive.length}</div>
          <div class="stat-sub">En curso</div>
        </div>
        <div class="stat-card green">
          <div class="stat-label">Completadas</div>
          <div class="stat-value">${myOrders.filter(o=>o.status==='completada').length}</div>
          <div class="stat-sub">Por entregar</div>
        </div>
        <div class="stat-card red">
          <div class="stat-label">Urgentes</div>
          <div class="stat-value">${myActive.filter(o=>o.priority==='urgente').length}</div>
          <div class="stat-sub">Alta prioridad</div>
        </div>
      </div>`;
    }

    /* ---- Grid inferior ---- */
    html += `<div class="dashboard-grid">`;

    // Recientes
    const recentOrders = Auth.hasRole('tecnico')
      ? DB.Orders.filter({ onlyMine: true, userId: user.id }).slice(0, 6)
      : DB.Orders.filter({}).slice(0, 6);

    html += `<div class="dashboard-card">
      <h3>📋 Órdenes recientes</h3>
      <div class="recent-list">`;
    if (recentOrders.length === 0) {
      html += `<p class="text-muted text-sm">No hay órdenes disponibles.</p>`;
    } else {
      recentOrders.forEach(o => {
        html += `<div class="recent-item" onclick="Router.navigate('order-detail',{id:'${o.id}'})">
          <div class="recent-item-left">
            <span class="recent-item-id">${o.id}</span>
            <span class="recent-item-client">${o.clientName}</span>
            <span class="recent-item-device">${DB.DEVICE_TYPES[o.deviceType]||o.deviceType} – ${o.deviceBrand}</span>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:.3rem">
            ${UI.statusBadge(o.status)}
            ${UI.priorityBadge(o.priority)}
          </div>
        </div>`;
      });
    }
    html += `</div></div>`;

    // Distribución por estado
    const total = stats.total || 1;
    html += `<div class="dashboard-card">
      <h3>📊 Estado de órdenes</h3>
      <div class="status-chart">`;
    const barColors = { recibida:'#0891b2', asignada:'#7c3aed', en_diagnostico:'#d97706', en_reparacion:'#ea580c', esperando_repuestos:'#b45309', completada:'#16a34a', entregada:'#0d9488', cancelada:'#dc2626' };
    Object.entries(DB.STATUSES).forEach(([key, val]) => {
      const count = stats[key] || 0;
      const pct = Math.round(count / total * 100);
      html += `<div class="status-row">
        <span class="status-row-label">${val.label}</span>
        <div class="status-bar-wrap"><div class="status-bar" style="width:${pct}%;background:${barColors[key]}"></div></div>
        <span class="status-row-count">${count}</span>
      </div>`;
    });
    html += `</div></div>`;

    html += `</div>`; // /dashboard-grid

    // Acciones rápidas
    html += `<div class="dashboard-card" style="margin-top:1rem">
      <h3>⚡ Acciones rápidas</h3>
      <div class="quick-actions">`;

    if (Auth.can('create_order')) {
      html += `<div class="quick-action-item" onclick="Router.navigate('order-form')">
        <span class="qa-icon">➕</span>
        <div><div class="qa-title">Nueva orden de servicio</div><div class="qa-desc">Registrar equipo de un cliente</div></div>
      </div>`;
    }
    if (Auth.can('assign_order')) {
      const pending = DB.Orders.filter({ status: 'recibida' });
      html += `<div class="quick-action-item" onclick="Router.navigate('orders',{status:'recibida'})">
        <span class="qa-icon">📌</span>
        <div><div class="qa-title">Órdenes sin asignar <span class="badge badge-danger" style="margin-left:.3rem">${pending.length}</span></div><div class="qa-desc">Asignar técnicos a órdenes pendientes</div></div>
      </div>`;
    }
    if (Auth.can('view_reports')) {
      html += `<div class="quick-action-item" onclick="Router.navigate('reports')">
        <span class="qa-icon">📈</span>
        <div><div class="qa-title">Ver reportes</div><div class="qa-desc">Estadísticas y rendimiento del taller</div></div>
      </div>`;
    }
    html += `<div class="quick-action-item" onclick="Router.navigate('orders')">
      <span class="qa-icon">🔍</span>
      <div><div class="qa-title">Buscar orden</div><div class="qa-desc">Consultar estado de cualquier orden</div></div>
    </div>`;

    html += `</div></div>`;

    document.getElementById('dashboard-content').innerHTML = html;
  }

  return { render };
})();

/* ============================================================
   ORDERS MODULE
   ============================================================ */
const OrdersModule = (() => {

  /* ---- Lista de órdenes ---- */
  function renderList(params = {}) {
    const user = Auth.getUser();
    const canCreate = Auth.can('create_order');

    // Botón "Nueva Orden"
    const btnNew = document.getElementById('btn-new-order');
    btnNew.classList.toggle('hidden', !canCreate);

    // Filtro de técnico (solo para roles con visión global)
    const filterAssignee = document.getElementById('filter-assignee');
    if (Auth.can('view_all_orders')) {
      filterAssignee.classList.remove('hidden');
      UI.populateTechSelect(filterAssignee);
    } else {
      filterAssignee.classList.add('hidden');
    }

    // Aplicar parámetros iniciales (ej: desde dashboard)
    if (params.status) document.getElementById('filter-status').value = params.status;

    // Subtitle
    const subtitle = document.getElementById('orders-subtitle');
    if (Auth.hasRole('tecnico')) {
      subtitle.textContent = 'Órdenes asignadas a ti';
    } else {
      subtitle.textContent = 'Todas las órdenes del sistema';
    }

    applyFilters();
  }

  function applyFilters() {
    const user   = Auth.getUser();
    const search = document.getElementById('filter-search').value.trim();
    const status = document.getElementById('filter-status').value;
    const prio   = document.getElementById('filter-priority').value;
    const tech   = document.getElementById('filter-assignee').value;

    const criteria = { search, status, priority: prio, assignedTo: tech || undefined };
    if (Auth.hasRole('tecnico')) {
      criteria.onlyMine = true;
      criteria.userId   = user.id;
    }

    const orders = DB.Orders.filter(criteria);
    renderTable(orders);
  }

  function renderTable(orders) {
    const tbody  = document.getElementById('orders-tbody');
    const empty  = document.getElementById('orders-empty');

    if (orders.length === 0) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    tbody.innerHTML = orders.map(o => {
      const tech = o.assignedTo ? DB.Users.getById(o.assignedTo) : null;
      const actions = buildRowActions(o);
      return `<tr>
        <td><span class="order-id">${o.id}</span></td>
        <td>
          <div class="client-info">
            <div class="client-name">${o.clientName}</div>
            <div class="client-phone">${o.clientPhone}</div>
          </div>
        </td>
        <td>
          <div class="device-info">
            <div class="device-brand">${o.deviceBrand}</div>
            <div class="device-model">${DB.DEVICE_TYPES[o.deviceType] || o.deviceType}${o.deviceModel ? ' – ' + o.deviceModel : ''}</div>
          </div>
        </td>
        <td>${UI.statusBadge(o.status)}</td>
        <td>${UI.priorityBadge(o.priority)}</td>
        <td class="technician-cell">${tech ? tech.name : '<span class="unassigned">Sin asignar</span>'}</td>
        <td class="date-cell">${UI.formatDate(o.createdAt)}</td>
        <td><div class="actions">${actions}</div></td>
      </tr>`;
    }).join('');
  }

  function buildRowActions(o) {
    let html = `<button class="btn btn-sm btn-secondary" title="Ver detalle" onclick="OrdersModule.renderDetail('${o.id}')">👁</button>`;
    if (Auth.can('assign_order') && o.status === 'recibida') {
      html += `<button class="btn btn-sm btn-purple" title="Asignar" onclick="OrdersModule.showAssignModal('${o.id}')">📌</button>`;
    }
    if (Auth.can('update_status') && !['entregada','cancelada'].includes(o.status)) {
      html += `<button class="btn btn-sm btn-warning" title="Cambiar estado" onclick="OrdersModule.showStatusModal('${o.id}')">🔄</button>`;
    }
    if (Auth.can('deliver_order') && o.status === 'completada') {
      html += `<button class="btn btn-sm btn-success" title="Marcar entregada" onclick="OrdersModule.markDelivered('${o.id}')">✅</button>`;
    }
    return html;
  }

  /* ---- Detalle de orden ---- */
  function renderDetail(orderId) {
    Router.navigate('order-detail', { id: orderId });
    const o = DB.Orders.getById(orderId);
    if (!o) {
      document.getElementById('order-detail-content').innerHTML = '<div class="card"><p>Orden no encontrada.</p></div>';
      return;
    }

    const createdByUser  = DB.Users.getById(o.createdBy);
    const assignedToUser = o.assignedTo ? DB.Users.getById(o.assignedTo) : null;
    const tech           = assignedToUser;

    /* ---- Header ---- */
    let html = `
      <div class="order-detail-header">
        <div class="order-detail-header-top">
          <div>
            <div class="order-detail-id">${o.id}</div>
            <div class="order-detail-badges">
              ${UI.statusBadge(o.status)}
              ${UI.priorityBadge(o.priority)}
            </div>
          </div>
          <div class="order-detail-actions">
            <button class="btn btn-secondary btn-sm" onclick="Router.navigate('orders')">← Volver</button>
            ${Auth.can('assign_order') && o.status === 'recibida'
              ? `<button class="btn btn-purple btn-sm" onclick="OrdersModule.showAssignModal('${o.id}')">📌 Asignar</button>` : ''}
            ${Auth.can('update_status') && !['entregada','cancelada'].includes(o.status)
              ? `<button class="btn btn-warning btn-sm" onclick="OrdersModule.showStatusModal('${o.id}')">🔄 Cambiar estado</button>` : ''}
            ${Auth.can('deliver_order') && o.status === 'completada'
              ? `<button class="btn btn-success btn-sm" onclick="OrdersModule.markDelivered('${o.id}')">✅ Entregar</button>` : ''}
            ${Auth.can('cancel_order') && !['entregada','cancelada'].includes(o.status)
              ? `<button class="btn btn-danger btn-sm" onclick="OrdersModule.cancelOrder('${o.id}')">✕ Cancelar</button>` : ''}
          </div>
        </div>
        <div class="order-detail-meta">
          <div class="order-meta-item">
            <span class="order-meta-label">Creada</span>
            <span class="order-meta-value">${UI.formatDate(o.createdAt, true)}</span>
          </div>
          <div class="order-meta-item">
            <span class="order-meta-label">Actualizada</span>
            <span class="order-meta-value">${UI.timeAgo(o.updatedAt)}</span>
          </div>
          <div class="order-meta-item">
            <span class="order-meta-label">Creada por</span>
            <span class="order-meta-value">${createdByUser ? createdByUser.name : '—'}</span>
          </div>
          <div class="order-meta-item">
            <span class="order-meta-label">Técnico asignado</span>
            <span class="order-meta-value">${tech ? tech.name : '<em>Sin asignar</em>'}</span>
          </div>
          ${o.estimatedDelivery ? `<div class="order-meta-item">
            <span class="order-meta-label">Entrega estimada</span>
            <span class="order-meta-value">${UI.formatDate(o.estimatedDelivery)}</span>
          </div>` : ''}
        </div>
      </div>`;

    /* ---- Grid de info ---- */
    html += `<div class="detail-grid">
      <div class="detail-card">
        <h3>👤 Cliente</h3>
        <div class="detail-row">
          <div class="detail-field">
            <span class="detail-field-label">Nombre</span>
            <span class="detail-field-value">${o.clientName}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Cédula / NIT</span>
            <span class="detail-field-value">${o.clientId || '—'}</span>
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-field">
            <span class="detail-field-label">Teléfono</span>
            <span class="detail-field-value">${o.clientPhone}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Correo</span>
            <span class="detail-field-value">${o.clientEmail || '—'}</span>
          </div>
        </div>
      </div>

      <div class="detail-card">
        <h3>💻 Equipo</h3>
        <div class="detail-row">
          <div class="detail-field">
            <span class="detail-field-label">Tipo</span>
            <span class="detail-field-value">${DB.DEVICE_TYPES[o.deviceType] || o.deviceType}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Marca</span>
            <span class="detail-field-value">${o.deviceBrand}</span>
          </div>
        </div>
        <div class="detail-row">
          <div class="detail-field">
            <span class="detail-field-label">Modelo</span>
            <span class="detail-field-value">${o.deviceModel || '—'}</span>
          </div>
          <div class="detail-field">
            <span class="detail-field-label">Serial / IMEI</span>
            <span class="detail-field-value">${o.serialNumber || '—'}</span>
          </div>
        </div>
        <div class="detail-field">
          <span class="detail-field-label">Accesorios entregados</span>
          <span class="detail-field-value">${o.accessories || 'Ninguno'}</span>
        </div>
      </div>
    </div>`;

    /* ---- Problema ---- */
    html += `<div class="detail-card" style="margin-bottom:1rem">
      <h3>🔍 Problema reportado</h3>
      <p style="line-height:1.6">${o.problemDescription}</p>
    </div>`;

    /* ---- Costos (si tiene permiso) ---- */
    if (Auth.can('set_cost')) {
      html += `<div class="detail-card" style="margin-bottom:1rem">
        <h3>💰 Costos</h3>
        <div class="cost-fields">
          <div class="cost-field">
            <label>Costo estimado</label>
            <input type="number" id="cost-estimated" placeholder="Ej: 150000" value="${o.estimatedCost || ''}" min="0" step="1000">
          </div>
          <div class="cost-field">
            <label>Costo final</label>
            <input type="number" id="cost-final" placeholder="Ej: 120000" value="${o.finalCost || ''}" min="0" step="1000">
          </div>
        </div>
        <div style="display:flex;gap:.5rem;margin-top:.8rem;align-items:center">
          <button class="btn btn-primary btn-sm" onclick="OrdersModule.saveCosts('${o.id}')">Guardar costos</button>
          <span class="text-sm text-muted">Estimado: ${UI.formatCurrency(o.estimatedCost)} &nbsp;|&nbsp; Final: ${UI.formatCurrency(o.finalCost)}</span>
        </div>
      </div>`;
    } else {
      html += `<div class="detail-card" style="margin-bottom:1rem">
        <h3>💰 Costos</h3>
        <div style="display:flex;gap:2rem;flex-wrap:wrap">
          <div class="detail-field"><span class="detail-field-label">Estimado</span><span class="detail-field-value">${UI.formatCurrency(o.estimatedCost)}</span></div>
          <div class="detail-field"><span class="detail-field-label">Final</span><span class="detail-field-value">${UI.formatCurrency(o.finalCost)}</span></div>
        </div>
      </div>`;
    }

    /* ---- Asignación (inline para líderes/admin) ---- */
    if (Auth.can('assign_order') && !['entregada','cancelada'].includes(o.status)) {
      html += `<div class="detail-card" style="margin-bottom:1rem">
        <h3>📌 Asignación de técnico</h3>
        <div class="assignment-panel">
          <select id="assign-select" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);background:var(--surface);min-width:220px"></select>
          <input type="date" id="assign-delivery" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius)" title="Fecha de entrega estimada" value="${o.estimatedDelivery ? o.estimatedDelivery.slice(0,10) : ''}">
          <button class="btn btn-purple btn-sm" onclick="OrdersModule.saveAssignment('${o.id}')">Guardar asignación</button>
        </div>
      </div>`;
    }

    /* ---- Cambio de estado (inline) ---- */
    if (Auth.can('update_status') && !['entregada','cancelada'].includes(o.status)) {
      const allowedNext = getNextStatuses(o.status, Auth.getRole());
      if (allowedNext.length > 0) {
        html += `<div class="detail-card" style="margin-bottom:1rem">
          <h3>🔄 Cambiar estado</h3>
          <div class="status-panel">
            <div class="status-panel-group">
              <label>Nuevo estado</label>
              <select id="status-select">
                ${allowedNext.map(s => `<option value="${s}">${DB.STATUSES[s].label}</option>`).join('')}
              </select>
            </div>
            <div class="status-panel-group" style="flex:1">
              <label>Nota / observación</label>
              <input type="text" id="status-note" placeholder="Opcional" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);width:100%">
            </div>
            <button class="btn btn-warning btn-sm" onclick="OrdersModule.changeStatus('${o.id}')">Actualizar</button>
          </div>
        </div>`;
      }
    }

    /* ---- Historial / timeline ---- */
    html += `<div class="timeline-card">
      <h3>📜 Historial de la orden</h3>
      <div class="timeline">`;

    const history = [...(o.history || [])].reverse();
    history.forEach(h => {
      const author = DB.Users.getById(h.authorId);
      const dotClass = h.type === 'created' ? 'created' : h.type === 'status_change' ? 'status' : h.type === 'assigned' ? 'assigned' : h.type === 'cost' ? 'cost' : 'note';
      html += `<div class="timeline-item">
        <div class="timeline-dot ${dotClass}"></div>
        <div class="timeline-header">
          <span class="timeline-author">${author ? author.name : 'Sistema'}</span>
          <span class="timeline-time">${UI.formatDate(h.createdAt, true)} · ${UI.timeAgo(h.createdAt)}</span>
        </div>
        <div class="timeline-content">${h.content}</div>
        ${h.previousStatus && h.newStatus ? `
          <div class="timeline-status-change">
            ${UI.statusBadge(h.previousStatus)}
            <span class="timeline-arrow">→</span>
            ${UI.statusBadge(h.newStatus)}
          </div>` : ''}
      </div>`;
    });

    html += `</div>`;

    /* ---- Agregar nota ---- */
    if (Auth.can('add_note') && !['entregada','cancelada'].includes(o.status)) {
      html += `<hr class="divider">
        <div>
          <strong style="font-size:.9rem">Agregar nota</strong>
          <div class="add-note-form" style="margin-top:.5rem">
            <textarea id="note-text" placeholder="Escribe una observación sobre esta orden..."></textarea>
            <button class="btn btn-secondary" onclick="OrdersModule.addNote('${o.id}')">Agregar</button>
          </div>
        </div>`;
    }

    html += `</div>`; // /timeline-card

    document.getElementById('order-detail-content').innerHTML = html;

    // Poblar select de asignación
    const assignSel = document.getElementById('assign-select');
    if (assignSel) UI.populateTechSelect(assignSel, o.assignedTo);
  }

  function getNextStatuses(current, role) {
    const all = {
      recibida:            ['asignada', 'cancelada'],
      asignada:            ['en_diagnostico', 'cancelada'],
      en_diagnostico:      ['en_reparacion', 'esperando_repuestos', 'completada', 'cancelada'],
      en_reparacion:       ['completada', 'esperando_repuestos', 'cancelada'],
      esperando_repuestos: ['en_reparacion', 'cancelada'],
      completada:          ['entregada'],
      entregada:           [],
      cancelada:           [],
    };
    const techOnly = {
      recibida:            [],
      asignada:            ['en_diagnostico'],
      en_diagnostico:      ['en_reparacion', 'esperando_repuestos', 'completada'],
      en_reparacion:       ['completada', 'esperando_repuestos'],
      esperando_repuestos: ['en_reparacion'],
      completada:          [],
      entregada:           [],
      cancelada:           [],
    };
    if (role === 'tecnico') return techOnly[current] || [];
    return all[current] || [];
  }

  /* ---- Formulario de nueva orden ---- */
  function renderForm(params = {}) {
    document.getElementById('order-form-title').textContent = 'Nueva Orden de Servicio';
    document.getElementById('order-form').reset();
    document.getElementById('btn-submit-form').textContent = 'Crear Orden de Servicio';
  }

  /* ---- Guardar nueva orden ---- */
  function submitForm(e) {
    e.preventDefault();
    const user = Auth.getUser();
    const id   = DB.Orders.nextId();
    const now  = new Date().toISOString();

    const order = {
      id,
      clientName:          document.getElementById('f-clientName').value.trim(),
      clientId:            document.getElementById('f-clientId').value.trim(),
      clientPhone:         document.getElementById('f-clientPhone').value.trim(),
      clientEmail:         document.getElementById('f-clientEmail').value.trim(),
      deviceType:          document.getElementById('f-deviceType').value,
      deviceBrand:         document.getElementById('f-deviceBrand').value.trim(),
      deviceModel:         document.getElementById('f-deviceModel').value.trim(),
      serialNumber:        document.getElementById('f-serialNumber').value.trim(),
      problemDescription:  document.getElementById('f-problemDescription').value.trim(),
      accessories:         document.getElementById('f-accessories').value.trim(),
      priority:            document.getElementById('f-priority').value,
      status:              'recibida',
      createdBy:           user.id,
      assignedTo:          null,
      assignedBy:          null,
      estimatedCost:       null,
      finalCost:           null,
      createdAt:           now,
      updatedAt:           now,
      estimatedDelivery:   null,
      completedAt:         null,
      deliveredAt:         null,
      history:             [{
        id:              DB.uuid(),
        type:            'created',
        authorId:        user.id,
        content:         'Orden de servicio creada.',
        previousStatus:  null,
        newStatus:       'recibida',
        createdAt:       now,
      }],
    };

    const initialNote = document.getElementById('f-initialNotes').value.trim();
    if (initialNote) {
      order.history.push({
        id: DB.uuid(), type: 'note', authorId: user.id,
        content: `Observación inicial: ${initialNote}`,
        previousStatus: null, newStatus: null, createdAt: now,
      });
    }

    DB.Orders.save(order);
    UI.toast(`Orden ${id} creada exitosamente`, 'success');
    renderDetail(id);
  }

  /* ---- Modal asignación ---- */
  function showAssignModal(orderId) {
    const o = DB.Orders.getById(orderId);
    if (!o) return;
    UI.showModal(
      `Asignar orden ${orderId}`,
      `<div class="form-group" style="margin-bottom:.8rem">
        <label>Técnico</label>
        <select id="modal-tech-select" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);width:100%;background:var(--surface)"></select>
      </div>
      <div class="form-group">
        <label>Fecha de entrega estimada</label>
        <input type="date" id="modal-delivery-date" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);width:100%" value="${o.estimatedDelivery ? o.estimatedDelivery.slice(0,10) : ''}">
      </div>`,
      `<button class="btn btn-secondary" onclick="UI.closeModal()">Cancelar</button>
       <button class="btn btn-purple" onclick="OrdersModule.saveAssignmentFromModal('${orderId}')">Asignar</button>`
    );
    UI.populateTechSelect(document.getElementById('modal-tech-select'), o.assignedTo);
  }

  function saveAssignmentFromModal(orderId) {
    const techId   = document.getElementById('modal-tech-select').value;
    const delivery = document.getElementById('modal-delivery-date').value;
    UI.closeModal();
    _doAssign(orderId, techId || null, delivery || null);
    reloadCurrentView(orderId);
  }

  function saveAssignment(orderId) {
    const techId   = document.getElementById('assign-select').value;
    const delivery = document.getElementById('assign-delivery').value;
    _doAssign(orderId, techId || null, delivery || null);
    renderDetail(orderId);
  }

  function _doAssign(orderId, techId, deliveryDate) {
    const o    = DB.Orders.getById(orderId);
    const user = Auth.getUser();
    if (!o) return;

    const prevTech   = o.assignedTo ? DB.Users.getById(o.assignedTo) : null;
    const newTech    = techId ? DB.Users.getById(techId) : null;
    const now        = new Date().toISOString();
    const prevStatus = o.status;

    o.assignedTo        = techId || null;
    o.assignedBy        = user.id;
    o.estimatedDelivery = deliveryDate ? new Date(deliveryDate).toISOString() : o.estimatedDelivery;
    o.updatedAt         = now;
    if (techId && o.status === 'recibida') o.status = 'asignada';

    const content = techId
      ? `Orden asignada a ${newTech ? newTech.name : techId}.`
      : 'Técnico desasignado.';

    o.history.push({
      id: DB.uuid(), type: 'status_change', authorId: user.id,
      content,
      previousStatus: prevStatus,
      newStatus: o.status,
      createdAt: now,
    });

    DB.Orders.save(o);
    UI.toast(content, 'success');
  }

  /* ---- Modal cambio de estado ---- */
  function showStatusModal(orderId) {
    const o = DB.Orders.getById(orderId);
    if (!o) return;
    const allowed = getNextStatuses(o.status, Auth.getRole());
    UI.showModal(
      `Actualizar estado – ${orderId}`,
      `<p style="margin-bottom:.8rem">Estado actual: ${UI.statusBadge(o.status)}</p>
       <div class="form-group" style="margin-bottom:.8rem">
         <label>Nuevo estado</label>
         <select id="modal-status-sel" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);width:100%;background:var(--surface)">
           ${allowed.map(s=>`<option value="${s}">${DB.STATUSES[s].label}</option>`).join('')}
         </select>
       </div>
       <div class="form-group">
         <label>Nota / observación</label>
         <textarea id="modal-status-note" rows="3" style="padding:.5rem .75rem;border:1.5px solid var(--border);border-radius:var(--radius);width:100%;resize:vertical" placeholder="Describe el motivo o avance del cambio..."></textarea>
       </div>`,
      `<button class="btn btn-secondary" onclick="UI.closeModal()">Cancelar</button>
       <button class="btn btn-warning" onclick="OrdersModule.changeStatusFromModal('${orderId}')">Actualizar</button>`
    );
  }

  function changeStatusFromModal(orderId) {
    const newStatus = document.getElementById('modal-status-sel').value;
    const note      = document.getElementById('modal-status-note').value.trim();
    UI.closeModal();
    _doStatusChange(orderId, newStatus, note);
    reloadCurrentView(orderId);
  }

  function changeStatus(orderId) {
    const newStatus = document.getElementById('status-select').value;
    const note      = document.getElementById('status-note').value.trim();
    _doStatusChange(orderId, newStatus, note);
    renderDetail(orderId);
  }

  function _doStatusChange(orderId, newStatus, note) {
    const o    = DB.Orders.getById(orderId);
    const user = Auth.getUser();
    if (!o || !newStatus) return;

    const prevStatus = o.status;
    const now        = new Date().toISOString();
    o.status         = newStatus;
    o.updatedAt      = now;
    if (newStatus === 'completada') o.completedAt = now;
    if (newStatus === 'entregada')  o.deliveredAt  = now;

    o.history.push({
      id: DB.uuid(), type: 'status_change', authorId: user.id,
      content: note || `Estado actualizado a: ${DB.STATUSES[newStatus].label}`,
      previousStatus: prevStatus,
      newStatus,
      createdAt: now,
    });

    DB.Orders.save(o);
    UI.toast(`Estado actualizado: ${DB.STATUSES[newStatus].label}`, 'success');
  }

  /* ---- Entregar ---- */
  function markDelivered(orderId) {
    UI.confirm(
      `¿Confirmar la entrega del equipo al cliente? Esta acción cerrará la orden <strong>${orderId}</strong>.`,
      () => { _doStatusChange(orderId, 'entregada', 'Equipo entregado al cliente.'); reloadCurrentView(orderId); },
      false
    );
  }

  /* ---- Cancelar ---- */
  function cancelOrder(orderId) {
    UI.confirm(
      `¿Cancelar la orden <strong>${orderId}</strong>? Esta acción no se puede deshacer fácilmente.`,
      () => { _doStatusChange(orderId, 'cancelada', 'Orden cancelada.'); reloadCurrentView(orderId); }
    );
  }

  /* ---- Costos ---- */
  function saveCosts(orderId) {
    const o = DB.Orders.getById(orderId);
    if (!o) return;
    const est   = document.getElementById('cost-estimated').value;
    const final = document.getElementById('cost-final').value;
    const user  = Auth.getUser();
    const now   = new Date().toISOString();

    o.estimatedCost = est   ? parseFloat(est)   : null;
    o.finalCost     = final ? parseFloat(final) : null;
    o.updatedAt     = now;
    o.history.push({
      id: DB.uuid(), type: 'cost', authorId: user.id,
      content: `Costos actualizados – Estimado: ${UI.formatCurrency(o.estimatedCost)} / Final: ${UI.formatCurrency(o.finalCost)}`,
      previousStatus: null, newStatus: null, createdAt: now,
    });
    DB.Orders.save(o);
    UI.toast('Costos guardados', 'success');
    renderDetail(orderId);
  }

  /* ---- Agregar nota ---- */
  function addNote(orderId) {
    const text = document.getElementById('note-text').value.trim();
    if (!text) { UI.toast('Escribe una nota antes de agregar', 'warning'); return; }
    const o    = DB.Orders.getById(orderId);
    const user = Auth.getUser();
    const now  = new Date().toISOString();
    o.updatedAt = now;
    o.history.push({
      id: DB.uuid(), type: 'note', authorId: user.id,
      content: text, previousStatus: null, newStatus: null, createdAt: now,
    });
    DB.Orders.save(o);
    UI.toast('Nota agregada', 'success');
    renderDetail(orderId);
  }

  function reloadCurrentView(orderId) {
    const current = Router.getCurrent();
    if (current === 'order-detail') renderDetail(orderId);
    else if (current === 'orders') applyFilters();
    else renderDetail(orderId);
  }

  return { renderList, renderForm, renderDetail, submitForm, showAssignModal, saveAssignmentFromModal, saveAssignment, showStatusModal, changeStatusFromModal, changeStatus, markDelivered, cancelOrder, saveCosts, addNote, applyFilters };
})();

/* ============================================================
   USERS MODULE
   ============================================================ */
const UsersModule = (() => {
  function render() {
    const users = DB.Users.getAll();

    let html = `<div class="users-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Usuario</th>
            <th>Rol</th>
            <th>Correo</th>
            <th>Teléfono</th>
            <th>Estado</th>
            <th>Creado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>`;

    users.forEach(u => {
      html += `<tr>
        <td>
          <div class="user-name-cell">
            <div class="user-avatar-cell">${UI.initials(u.name)}</div>
            <div>
              <div style="font-weight:600">${u.name}</div>
              <div style="font-size:.8rem;color:var(--text-muted)">@${u.username}</div>
            </div>
          </div>
        </td>
        <td>${UI.roleBadge(u.role)}</td>
        <td style="font-size:.88rem">${u.email}</td>
        <td style="font-size:.88rem">${u.phone || '—'}</td>
        <td>
          <span class="status-dot ${u.active ? 'active' : 'inactive'}"></span>
          <span style="font-size:.85rem;margin-left:.4rem">${u.active ? 'Activo' : 'Inactivo'}</span>
        </td>
        <td class="date-cell">${UI.formatDate(u.createdAt)}</td>
        <td>
          <div class="actions">
            <button class="btn btn-sm btn-secondary" onclick="UsersModule.showEditModal('${u.id}')">✏️ Editar</button>
            <button class="btn btn-sm btn-${u.active ? 'danger' : 'success'}" onclick="UsersModule.toggleActive('${u.id}')">
              ${u.active ? '🔒 Desactivar' : '🔓 Activar'}
            </button>
          </div>
        </td>
      </tr>`;
    });

    html += `</tbody></table></div>`;
    document.getElementById('users-content').innerHTML = html;
  }

  function showCreateModal() {
    UI.showModal(
      'Nuevo usuario',
      `<div class="user-form">
        <div class="form-row">
          <div class="form-group"><label>Nombre completo *</label><input type="text" id="uf-name" placeholder="Nombre completo"></div>
          <div class="form-group"><label>Usuario *</label><input type="text" id="uf-username" placeholder="nombre.usuario"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Contraseña *</label><input type="password" id="uf-password" placeholder="Mínimo 6 caracteres"></div>
          <div class="form-group"><label>Rol *</label>
            <select id="uf-role">
              ${Object.entries(DB.ROLES).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Correo</label><input type="email" id="uf-email" placeholder="correo@sos.com"></div>
          <div class="form-group"><label>Teléfono</label><input type="tel" id="uf-phone" placeholder="300-000-0000"></div>
        </div>
      </div>`,
      `<button class="btn btn-secondary" onclick="UI.closeModal()">Cancelar</button>
       <button class="btn btn-primary" onclick="UsersModule.createUser()">Crear usuario</button>`
    );
  }

  function createUser() {
    const name     = document.getElementById('uf-name').value.trim();
    const username = document.getElementById('uf-username').value.trim().toLowerCase();
    const password = document.getElementById('uf-password').value;
    const role     = document.getElementById('uf-role').value;
    const email    = document.getElementById('uf-email').value.trim();
    const phone    = document.getElementById('uf-phone').value.trim();

    if (!name || !username || !password || !role) { UI.toast('Completa los campos obligatorios', 'warning'); return; }
    if (password.length < 6) { UI.toast('La contraseña debe tener al menos 6 caracteres', 'warning'); return; }
    if (DB.Users.getByUsername(username)) { UI.toast('Ese nombre de usuario ya existe', 'error'); return; }

    const user = {
      id:        DB.Users.nextId(),
      username, name, role, email, phone,
      password:  DB.hashPwd(password),
      active:    true,
      createdAt: new Date().toISOString(),
    };
    DB.Users.save(user);
    UI.closeModal();
    UI.toast(`Usuario ${name} creado exitosamente`, 'success');
    render();
  }

  function showEditModal(userId) {
    const u = DB.Users.getById(userId);
    if (!u) return;
    UI.showModal(
      `Editar usuario – ${u.name}`,
      `<div class="user-form">
        <div class="form-row">
          <div class="form-group"><label>Nombre completo</label><input type="text" id="uf-name" value="${u.name}"></div>
          <div class="form-group"><label>Usuario</label><input type="text" id="uf-username" value="${u.username}"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Nueva contraseña <small style="font-weight:400;color:var(--text-muted)">(dejar vacío para no cambiar)</small></label><input type="password" id="uf-password" placeholder="Nueva contraseña..."></div>
          <div class="form-group"><label>Rol</label>
            <select id="uf-role">
              ${Object.entries(DB.ROLES).map(([k,v])=>`<option value="${k}"${u.role===k?' selected':''}>${v}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Correo</label><input type="email" id="uf-email" value="${u.email}"></div>
          <div class="form-group"><label>Teléfono</label><input type="tel" id="uf-phone" value="${u.phone || ''}"></div>
        </div>
      </div>`,
      `<button class="btn btn-secondary" onclick="UI.closeModal()">Cancelar</button>
       <button class="btn btn-primary" onclick="UsersModule.saveEdit('${userId}')">Guardar cambios</button>`
    );
  }

  function saveEdit(userId) {
    const u        = DB.Users.getById(userId);
    const password = document.getElementById('uf-password').value;
    const username = document.getElementById('uf-username').value.trim().toLowerCase();
    if (!u) return;

    // verificar username único (si cambió)
    if (username !== u.username && DB.Users.getByUsername(username)) {
      UI.toast('Ese nombre de usuario ya existe', 'error'); return;
    }

    u.name     = document.getElementById('uf-name').value.trim() || u.name;
    u.username = username || u.username;
    u.role     = document.getElementById('uf-role').value;
    u.email    = document.getElementById('uf-email').value.trim();
    u.phone    = document.getElementById('uf-phone').value.trim();
    if (password && password.length >= 6) u.password = DB.hashPwd(password);
    else if (password && password.length < 6) { UI.toast('La contraseña debe tener al menos 6 caracteres', 'warning'); return; }

    DB.Users.save(u);
    // refrescar sesión si se editó el propio usuario
    const session = Auth.getUser();
    if (session && session.id === u.id) sessionStorage.setItem('sos_session', JSON.stringify(u));
    UI.closeModal();
    UI.toast('Usuario actualizado', 'success');
    render();
  }

  function toggleActive(userId) {
    const u = DB.Users.getById(userId);
    if (!u) return;
    if (u.id === Auth.getUser().id) { UI.toast('No puedes desactivar tu propia cuenta', 'error'); return; }
    UI.confirm(
      `¿${u.active ? 'Desactivar' : 'Activar'} al usuario <strong>${u.name}</strong>?`,
      () => {
        u.active = !u.active;
        DB.Users.save(u);
        UI.toast(`Usuario ${u.active ? 'activado' : 'desactivado'}`, 'info');
        render();
      }
    );
  }

  return { render, showCreateModal, createUser, showEditModal, saveEdit, toggleActive };
})();

/* ============================================================
   REPORTS MODULE
   ============================================================ */
const ReportsModule = (() => {
  function render() {
    const orders = DB.Orders.getAll();
    const stats  = DB.Orders.getStats();
    const techs  = DB.Users.getTechnicians();

    /* ---- métricas globales ---- */
    const delivered  = orders.filter(o => o.status === 'entregada');
    const cancelled  = orders.filter(o => o.status === 'cancelada');
    const revenue    = delivered.reduce((s, o) => s + (o.finalCost || 0), 0);
    const avgTime    = _avgDays(delivered);

    let html = `<div class="reports-grid">`;

    html += `<div class="report-card">
      <h3>📦 Resumen general</h3>
      <div class="report-stat-big">${stats.total}</div>
      <div class="report-stat-label">Órdenes totales</div>
      <hr class="divider">
      <div style="display:flex;gap:1.5rem;flex-wrap:wrap;margin-top:.5rem">
        <div><div style="font-weight:700;font-size:1.1rem;color:var(--success)">${stats.entregada}</div><div class="text-sm text-muted">Entregadas</div></div>
        <div><div style="font-weight:700;font-size:1.1rem;color:var(--danger)">${cancelled.length}</div><div class="text-sm text-muted">Canceladas</div></div>
        <div><div style="font-weight:700;font-size:1.1rem;color:var(--warning)">${stats.unassigned}</div><div class="text-sm text-muted">Sin asignar</div></div>
        <div><div style="font-weight:700;font-size:1.1rem;color:var(--purple)">${stats.urgent}</div><div class="text-sm text-muted">Urgentes</div></div>
      </div>
    </div>`;

    html += `<div class="report-card">
      <h3>💰 Ingresos (órdenes entregadas)</h3>
      <div class="report-stat-big" style="font-size:1.6rem">${UI.formatCurrency(revenue)}</div>
      <div class="report-stat-label">Total facturado</div>
      <hr class="divider">
      <div style="display:flex;gap:1.5rem;margin-top:.5rem">
        <div><div style="font-weight:700;font-size:1rem">${delivered.length}</div><div class="text-sm text-muted">Órdenes pagadas</div></div>
        <div><div style="font-weight:700;font-size:1rem">${delivered.length ? UI.formatCurrency(revenue / delivered.length) : '—'}</div><div class="text-sm text-muted">Promedio por orden</div></div>
        <div><div style="font-weight:700;font-size:1rem">${avgTime} días</div><div class="text-sm text-muted">Tiempo promedio</div></div>
      </div>
    </div>`;

    /* ---- por estado ---- */
    const total = stats.total || 1;
    const barColors = { recibida:'#0891b2',asignada:'#7c3aed',en_diagnostico:'#d97706',en_reparacion:'#ea580c',esperando_repuestos:'#b45309',completada:'#16a34a',entregada:'#0d9488',cancelada:'#dc2626' };
    html += `<div class="report-card">
      <h3>📊 Distribución por estado</h3>
      <div class="status-chart">`;
    Object.entries(DB.STATUSES).forEach(([key, val]) => {
      const count = stats[key] || 0;
      const pct   = Math.round(count / total * 100);
      html += `<div class="status-row">
        <span class="status-row-label">${val.label}</span>
        <div class="status-bar-wrap"><div class="status-bar" style="width:${pct}%;background:${barColors[key]}"></div></div>
        <span class="status-row-count">${count}</span>
      </div>`;
    });
    html += `</div></div>`;

    /* ---- por prioridad ---- */
    const prioCounts = { baja: 0, normal: 0, alta: 0, urgente: 0 };
    orders.forEach(o => { if (prioCounts[o.priority] !== undefined) prioCounts[o.priority]++; });
    html += `<div class="report-card">
      <h3>🚦 Distribución por prioridad</h3>
      <div class="status-chart">`;
    const prioColors = { baja:'#94a3b8', normal:'#0891b2', alta:'#d97706', urgente:'#dc2626' };
    Object.entries(DB.PRIORITIES).forEach(([key, val]) => {
      const count = prioCounts[key] || 0;
      const pct   = Math.round(count / total * 100);
      html += `<div class="status-row">
        <span class="status-row-label">${val.label}</span>
        <div class="status-bar-wrap"><div class="status-bar" style="width:${pct}%;background:${prioColors[key]}"></div></div>
        <span class="status-row-count">${count}</span>
      </div>`;
    });
    html += `</div></div>`;

    /* ---- Rendimiento de técnicos ---- */
    html += `<div class="report-card" style="grid-column:span 2">
      <h3>👨‍🔧 Rendimiento por técnico</h3>
      <div>`;
    if (techs.length === 0) {
      html += `<p class="text-muted text-sm">No hay técnicos registrados.</p>`;
    } else {
      techs.forEach(t => {
        const mine       = orders.filter(o => o.assignedTo === t.id);
        const mineActive = mine.filter(o => !['entregada','cancelada'].includes(o.status));
        const mineDone   = mine.filter(o => o.status === 'entregada');
        html += `<div class="tech-row">
          <div class="tech-row-info">
            <div class="tech-mini-avatar">${UI.initials(t.name)}</div>
            <div>
              <div style="font-weight:600;font-size:.9rem">${t.name}</div>
              <div style="font-size:.78rem;color:var(--text-muted)">${DB.ROLES[t.role]}</div>
            </div>
          </div>
          <div class="tech-stats">
            <div class="tech-stat-item"><span class="tech-stat-num">${mine.length}</span><span class="tech-stat-lbl">Total</span></div>
            <div class="tech-stat-item"><span class="tech-stat-num" style="color:var(--warning)">${mineActive.length}</span><span class="tech-stat-lbl">Activas</span></div>
            <div class="tech-stat-item"><span class="tech-stat-num" style="color:var(--success)">${mineDone.length}</span><span class="tech-stat-lbl">Entregadas</span></div>
          </div>
        </div>`;
      });
    }
    html += `</div></div>`;

    /* ---- Tipos de equipo ---- */
    const typeCounts = {};
    orders.forEach(o => { typeCounts[o.deviceType] = (typeCounts[o.deviceType] || 0) + 1; });
    const sortedTypes = Object.entries(typeCounts).sort((a,b) => b[1]-a[1]);
    html += `<div class="report-card">
      <h3>🖥 Tipos de equipo atendidos</h3>
      <div class="status-chart">`;
    const maxT = sortedTypes.length ? sortedTypes[0][1] : 1;
    sortedTypes.forEach(([type, count]) => {
      const pct = Math.round(count / maxT * 100);
      html += `<div class="status-row">
        <span class="status-row-label" style="font-size:.83rem">${DB.DEVICE_TYPES[type] || type}</span>
        <div class="status-bar-wrap"><div class="status-bar" style="width:${pct}%;background:var(--primary)"></div></div>
        <span class="status-row-count">${count}</span>
      </div>`;
    });
    html += `</div></div>`;

    html += `</div>`; // /reports-grid
    document.getElementById('reports-content').innerHTML = html;
  }

  function _avgDays(orders) {
    const withDates = orders.filter(o => o.createdAt && o.deliveredAt);
    if (!withDates.length) return '—';
    const avg = withDates.reduce((s, o) => s + (new Date(o.deliveredAt) - new Date(o.createdAt)), 0) / withDates.length;
    return (avg / 86400000).toFixed(1);
  }

  return { render };
})();

/* ============================================================
   APP – Inicialización y eventos globales
   ============================================================ */
function fillLogin(u, p) {
  document.getElementById('login-username').value = u;
  document.getElementById('login-password').value = p;
}

(function init() {
  DB.init();

  const user = Auth.init();

  if (user) {
    showApp(user);
  } else {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('main-app').classList.add('hidden');
  }

  /* ---- Login ---- */
  document.getElementById('login-form').addEventListener('submit', e => {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    const errEl    = document.getElementById('login-error');
    const user     = Auth.login(username, password);
    if (user) {
      errEl.classList.add('hidden');
      showApp(user);
    } else {
      errEl.textContent = 'Usuario o contraseña incorrectos. Verifica tus datos.';
      errEl.classList.remove('hidden');
    }
  });

  /* ---- Logout ---- */
  document.getElementById('logout-btn').addEventListener('click', () => {
    Auth.logout();
    document.getElementById('main-app').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('login-form').reset();
    document.getElementById('login-error').classList.add('hidden');
  });

  /* ---- Sidebar collapse ---- */
  const sidebar    = document.getElementById('sidebar');
  const mainWrap   = document.getElementById('main-wrapper');
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  collapseBtn.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainWrap.classList.toggle('sidebar-collapsed');
  });

  /* ---- Mobile menu ---- */
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebar.classList.toggle('mobile-open');
  });
  document.getElementById('main-wrapper').addEventListener('click', () => {
    sidebar.classList.remove('mobile-open');
  });

  /* ---- Modal close ---- */
  document.getElementById('modal-close-btn').addEventListener('click', UI.closeModal);
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) UI.closeModal();
  });

  /* ---- Nav items ---- */
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      const view = item.dataset.view;
      if (view) Router.navigate(view);
    });
  });

  /* ---- Botón nueva orden (lista) ---- */
  document.getElementById('btn-new-order').addEventListener('click', () => Router.navigate('order-form'));

  /* ---- Botón volver desde formulario ---- */
  document.getElementById('btn-back-from-form').addEventListener('click',  () => Router.navigate('orders'));
  document.getElementById('btn-cancel-form').addEventListener('click',     () => Router.navigate('orders'));

  /* ---- Submit formulario de orden ---- */
  document.getElementById('order-form').addEventListener('submit', OrdersModule.submitForm);

  /* ---- Nuevo usuario ---- */
  document.getElementById('btn-new-user').addEventListener('click', UsersModule.showCreateModal);

  /* ---- Refrescar reportes ---- */
  document.getElementById('btn-refresh-reports').addEventListener('click', ReportsModule.render);

  /* ---- Filtros de órdenes ---- */
  ['filter-search', 'filter-status', 'filter-priority', 'filter-assignee'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', OrdersModule.applyFilters);
  });
  document.getElementById('btn-clear-filters').addEventListener('click', () => {
    document.getElementById('filter-search').value   = '';
    document.getElementById('filter-status').value   = '';
    document.getElementById('filter-priority').value = '';
    document.getElementById('filter-assignee').value = '';
    OrdersModule.applyFilters();
  });

  /* ---- Reloj en topbar ---- */
  function updateClock() {
    const el = document.getElementById('topbar-datetime');
    if (el) el.textContent = new Date().toLocaleString('es-CO', { weekday:'short', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' });
  }
  updateClock();
  setInterval(updateClock, 60000);
})();

function showApp(user) {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');

  /* ---- Datos del usuario en sidebar ---- */
  document.getElementById('sidebar-avatar').textContent    = UI.initials(user.name);
  document.getElementById('sidebar-user-name').textContent = user.name;
  document.getElementById('sidebar-user-role').textContent = DB.ROLES[user.role] || user.role;

  /* ---- Mostrar/ocultar ítems de nav según rol ---- */
  document.querySelectorAll('.nav-item-restricted').forEach(item => {
    const roles = (item.dataset.roles || '').split(',');
    item.classList.toggle('hidden', !roles.includes(user.role));
  });

  /* ---- Badge de órdenes sin asignar (solo roles con visión global) ---- */
  if (['admin', 'aux_cliente', 'tecnico_lider'].includes(user.role)) {
    const badge   = document.getElementById('nav-badge-orders');
    const pending = DB.Orders.filter({ status: 'recibida' }).length;
    if (pending > 0) {
      badge.textContent = pending;
      badge.classList.remove('hidden');
    }
  }

  Router.navigate('dashboard');
}
