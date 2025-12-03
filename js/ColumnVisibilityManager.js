import { REPORT_CONFIG } from './config/tableConfigs.js';
import { ColConfigService } from './services/ColConfigService.js';
import { RolesService } from './services/RolesService.js';
import { UsersService } from './services/UsersService.js';

export class ColumnVisibilityManager {
    constructor() {
        this.currentUserId = null;
        this.currentRoleId = 'admin';

        this.availableRoles = [];
        this.availableUsers = [];
        this.availableColumns = this.getColumnsForTable('producto');

        this.currentConfigId = null;
    }

    getColumnsForTable(tableName) {
        const config = REPORT_CONFIG[tableName];
        if (!config || !config.fields || !config.headers) {
            return [];
        }
        return config.fields.map((fieldId, index) => ({
            id: fieldId,
            label: config.headers[index],
            defaultVisible: true
        }));
    }

    _renderColumnSwitches(visibleColumnIds) {
        return this.availableColumns.map(col => {
            const isChecked = visibleColumnIds.includes(col.id) ? 'checked' : '';

            // CORRECCIÓN 1: Normalizar el texto a Title Case (Capitalización de cada palabra)
            const formattedLabel = col.label
                .toLowerCase()
                .split(' ')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ');

            return `
                <div class="column-switch-item">
                    <span class="column-label">${formattedLabel}</span>
                    <label class="switch">
                        <input type="checkbox" class="column-toggle" data-column-id="${col.id}" ${isChecked}>
                        <span class="slider round"></span>
                    </label>
                </div>
            `;
        }).join('');
    }

    _renderUserOptions(users, selectedUserId = null) {
        const defaultOption = '<option value="">-- Sin anulación (Usar Rol) --</option>';

        const optionsHTML = users.map(user =>
            `<option value="${user.id}" ${user.id === selectedUserId ? 'selected' : ''}>${user.name}</option>`
        ).join('');

        // Hacemos que la opción por defecto esté seleccionada si no hay un usuario específico
        return defaultOption.replace('value=""', `value="" ${!selectedUserId ? 'selected' : ''}`) + optionsHTML;
    }

    async renderPanel(tableName) {
        // CORRECCIÓN 2: Reiniciar el ID de usuario al abrir el modal para una nueva tabla
        this.currentUserId = null;

        this.availableColumns = this.getColumnsForTable(tableName);
        if (this.availableColumns.length === 0) {
            return `<div class="error-message">Configuración de tabla no encontrada o incompleta para: ${tableName}.</div>`;
        }

        this.availableRoles = await RolesService.getAllRoles();
        this.availableUsers = await UsersService.getAllUsers();

        if (this.availableRoles.length === 0 && this.currentRoleId) {
            this.availableRoles = [{ id: this.currentRoleId, name: this.currentRoleId.toUpperCase() }];
        } else if (this.availableRoles.length > 0) {
            if (!this.availableRoles.some(r => r.id === this.currentRoleId)) {
                this.currentRoleId = this.availableRoles[0].id;
            }
        }

        // loadConfigFromDB se llama con this.currentUserId = null, por lo que carga la configuración de Rol.
        const initialConfig = await this.loadConfigFromDB(tableName, this.currentRoleId, this.currentUserId);
        const initialVisibleIds = initialConfig.columnas_visibles;
        this.currentConfigId = initialConfig.id;

        const roleOptionsHTML = this.availableRoles.map(role =>
            `<option value="${role.id}" ${role.id === this.currentRoleId ? 'selected' : ''}>${role.name}</option>`
        ).join('');

        const initialFilteredUsers = this.availableUsers.filter(user => user.rol === this.currentRoleId);
        // this.currentUserId es null, así que se selecciona "-- Sin anulación (Usar Rol) --"
        const userOptionsHTML = this._renderUserOptions(initialFilteredUsers, this.currentUserId);

        const initialColumnSwitchesHTML = this._renderColumnSwitches(initialVisibleIds);

        const currentRoleName = this.availableRoles.find(r => r.id === this.currentRoleId)?.name || 'N/A';
        const formattedTableName = tableName.charAt(0).toUpperCase() + tableName.slice(1).replace(/_/g, ' ');
        const initialInfoText = this.currentUserId
            ? `Anulación de Usuario: <strong>${this.availableUsers.find(u => u.id === this.currentUserId)?.name || 'N/A'}</strong>`
            : `Configuración por Rol: <strong>${currentRoleName}</strong>`;

        return `
            <div id="column-visibility-manager-container" class="config-modal-body">
                <div class="config-header">
                    <h2 class="config-title">Gestión de Visibilidad de Columnas: ${formattedTableName}</h2>
                    <p class="config-instruction">Seleccione un rol o un usuario específico para configurar las columnas visibles en la tabla de ${formattedTableName}.</p>
                </div>

                <div class="config-content-wrapper">
                    <div class="config-controls-side">
                        <h3 class="config-section-title">Configuración de Roles y Usuarios</h3>

                        <div class="control-group">
                            <label class="control-label">Aplicar a Rol:</label>
                            <div class="input-group">
                                <span class="input-group-text"><i class="fas fa-user-shield"></i></span>
                                <select id="role-select" class="form-control-select">
                                    ${roleOptionsHTML}
                                </select>
                            </div>
                        </div>

                        <div class="control-group">
                            <label class="control-label">Anulación por Usuario (Opcional):</label>
                            <div class="input-group">
                                <span class="input-group-text"><i class="fas fa-user"></i></span>
                                <select id="user-select" class="form-control-select">
                                    ${userOptionsHTML}
                                </select>
                            </div>
                        </div>

                        <div class="role-info-box" id="info-box-status">
                            <strong>Configuración Activa:</strong> <span id="selected-role-name">${initialInfoText}</span>
                            <p>La configuración de usuario anula a la configuración de rol.</p>
                        </div>
                    </div>

                    <div class="column-list-side">
                        <div class="column-list-header">
                            <h3 class="config-section-title">Columnas de la Tabla de ${formattedTableName}</h3>
                            <a href="#" id="select-all-columns" class="select-all-link">Seleccionar todas</a>
                        </div>

                        <div id="column-switches-list" class="column-switches-list">
                            ${initialColumnSwitchesHTML}
                        </div>
                    </div>
                </div>

                <div class="config-footer">
                    <button type="button" class="btn-cancel" id="cancel-config-btn">Cancelar</button>
                    <button type="button" class="btn-save-changes" id="save-config-btn">Guardar Cambios</button>
                </div>
            </div>
        `;
    }

    async loadConfigFromDB(tableName, roleId, userId = null) {
        const configResult = await ColConfigService.getConfig(tableName, roleId, userId);

        if (configResult) {
            return configResult;
        } else {
            const defaultColumns = this.getColumnsForTable(tableName).map(c => c.id);
            return {
                id: null,
                columnas_visibles: defaultColumns
            };
        }
    }

    async initializePanelListeners(tableName) {
        const roleSelect = document.getElementById('role-select');
        const userSelect = document.getElementById('user-select');
        const selectedRoleNameSpan = document.getElementById('selected-role-name');
        const selectAllLink = document.getElementById('select-all-columns');
        const columnSwitchesList = document.getElementById('column-switches-list');
        const saveButton = document.getElementById('save-config-btn');
        const cancelButton = document.getElementById('cancel-config-btn');
        const modal = document.getElementById('crud-modal');

        const loadAndRefreshConfig = async (event) => {
            const roleId = roleSelect.value;
            let selectedUserId = userSelect.value || null;

            const selectedRole = this.availableRoles.find(r => r.id === roleId);

            const filteredUsers = this.availableUsers.filter(user => user.rol === (selectedRole ? selectedRole.id : null));

            if (event && event.target.id === 'role-select') {
                if (selectedUserId && !filteredUsers.some(u => u.id === selectedUserId)) {
                    selectedUserId = null;
                }
            }

            // El problema de selección se resuelve asegurando que el ID seleccionado 
            // se mantenga y se use explícitamente al regenerar las opciones.
            userSelect.innerHTML = this._renderUserOptions(filteredUsers, selectedUserId);

            // Tras regenerar el HTML, el valor del elemento select se establece
            let effectiveUserId = userSelect.value || null;

            if (effectiveUserId) {
                const userName = userSelect.options[userSelect.selectedIndex].text;
                selectedRoleNameSpan.innerHTML = `Anulación de Usuario: <strong>${userName}</strong>`;
            } else {
                const roleName = roleSelect.options[roleSelect.selectedIndex].text;
                selectedRoleNameSpan.innerHTML = `Configuración por Rol: <strong>${roleName}</strong>`;
            }

            const config = await this.loadConfigFromDB(tableName, roleId, effectiveUserId);
            this.currentConfigId = config.id;
            this.currentRoleId = effectiveUserId ? null : roleId;
            this.currentUserId = effectiveUserId;
            this.updateSwitches(config.columnas_visibles);
            saveButton.disabled = false;
        };

        // Al inicializar, forzamos la carga inicial.
        loadAndRefreshConfig({ target: { id: 'role-select' } });

        roleSelect.addEventListener('change', loadAndRefreshConfig);
        userSelect.addEventListener('change', loadAndRefreshConfig);

        if (selectAllLink && columnSwitchesList) {
            selectAllLink.addEventListener('click', (e) => {
                e.preventDefault();
                const allSwitches = columnSwitchesList.querySelectorAll('.column-toggle');
                const isAllChecked = Array.from(allSwitches).every(s => s.checked);

                allSwitches.forEach(s => s.checked = !isAllChecked);
                selectAllLink.textContent = !isAllChecked ? 'Deseleccionar todas' : 'Seleccionar todas';
            });
        }

        if (saveButton && modal) {
            saveButton.addEventListener('click', async () => {
                if (saveButton.disabled) return;

                const selectedColumns = Array.from(columnSwitchesList.querySelectorAll('.column-toggle'))
                    .filter(s => s.checked)
                    .map(s => s.getAttribute('data-column-id'));

                const isUserOverride = userSelect.value !== "";

                let targetRoleId = null;
                let targetUserId = null;
                let existingId = null;

                if (isUserOverride) {
                    targetUserId = userSelect.value;
                    // Buscamos configuración existente por USUARIO (rol_id=null)
                    const existingConfig = await ColConfigService.getConfig(tableName, null, targetUserId);
                    existingId = existingConfig ? existingConfig.id : null;
                } else {
                    targetRoleId = roleSelect.value;
                    // Buscamos configuración existente por ROL (usuario_id=null)
                    const existingConfig = await ColConfigService.getConfig(tableName, targetRoleId, null);
                    existingId = existingConfig ? existingConfig.id : null;
                }

                const success = await ColConfigService.saveConfig(
                    tableName,
                    targetRoleId,
                    targetUserId,
                    selectedColumns,
                    existingId
                );

                const targetName = isUserOverride
                    ? userSelect.options[userSelect.selectedIndex].text
                    : roleSelect.options[roleSelect.selectedIndex].text;
                const targetType = isUserOverride ? 'usuario' : 'rol';

                if (success) {
                    alert(`Configuración para el ${targetType} '${targetName}' guardada con éxito.`);
                } else {
                    alert(`Error al guardar la configuración para el ${targetType} '${targetName}'.`);
                }

                modal.classList.remove('active');
                document.getElementById('modal-body').innerHTML = '';
            });
        }

        if (cancelButton && modal) {
            cancelButton.addEventListener('click', () => {
                modal.classList.remove('active');
                document.getElementById('modal-body').innerHTML = '';
            });
        }
    }

    updateSwitches(visibleIds) {
        const columnSwitchesList = document.getElementById('column-switches-list');
        if (columnSwitchesList) {
            columnSwitchesList.innerHTML = this._renderColumnSwitches(visibleIds);
            const selectAllLink = document.getElementById('select-all-columns');
            if (selectAllLink) {
                const allSwitches = columnSwitchesList.querySelectorAll('.column-toggle');
                const isAllChecked = Array.from(allSwitches).every(s => s.checked);
                selectAllLink.textContent = isAllChecked ? 'Deseleccionar todas' : 'Seleccionar todas';
            }
        }
    }
}