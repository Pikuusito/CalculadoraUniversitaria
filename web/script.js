const NOTA_MINIMA = 10.5;
const courseGoals = [NOTA_MINIMA, 12, 14, 15, 16, 17, 18, 19, 20];

const tabs = {
    curso: {
        button: document.getElementById('tab-curso'),
        view: document.getElementById('view-curso'),
        title: 'Calcula tu nota del curso',
        description: 'Revisa tu avance y descubre qué nota necesitas para alcanzar tu meta.'
    },
    pga: {
        button: document.getElementById('tab-pga'),
        view: document.getElementById('view-pga'),
        title: 'Calcula tu promedio general',
        description: 'Consulta tu Promedio General Acumulado (PGA) ponderado por los créditos de tus cursos.'
    }
};
const heroTitle = document.getElementById('hero-title');
const heroDescription = document.getElementById('hero-description');
const hero = heroTitle.closest('.hero');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const runningAnimations = new WeakMap();
let activeTab = 'curso';

const components = {
    u1: { name: 'Unidad 1', weight: 0.20 },
    parcial: { name: 'Examen Parcial', weight: 0.25 },
    u2: { name: 'Unidad 2', weight: 0.20 },
    final: { name: 'Examen Final', weight: 0.35 }
};
const courseComponents = Object.entries(components);
for (const [id, component] of courseComponents) {
    component.grade = document.getElementById(`nota-${id}`);
    const toggle = document.getElementById(`check-sub-${id}`);
    if (toggle) {
        component.subnotes = {
            toggle,
            label: document.getElementById(`label-nota-${id}`),
            single: document.getElementById(`single-${id}`),
            multi: document.getElementById(`multi-${id}`),
            addButton: document.querySelector(`#multi-${id} .btn-sm`),
            list: document.getElementById(`subnotes-list-${id}`),
            average: document.getElementById(`subnotes-average-${id}`),
            evaluatedWeight: document.getElementById(`subnotes-weight-${id}`)
        };
    }
}

const courseName = document.getElementById('courseName');
const courseResetButton = document.getElementById('reset-curso');
const coursePanel = document.getElementById('result-curso');
const courseResult = {
    panel: coursePanel,
    score: coursePanel.querySelector('.score-display'),
    title: document.getElementById('res-course-title'),
    points: document.getElementById('res-puntos'),
    goals: document.getElementById('res-metas-container'),
    goalList: document.getElementById('res-metas-body'),
    finalMessage: document.getElementById('res-final-message'),
    progressBar: document.getElementById('res-progress'),
    progressFill: document.getElementById('res-progress-fill'),
    progressLabel: document.getElementById('res-porcentaje')
};

const pgaList = document.getElementById('pga-courses-list');
const pgaPanel = document.getElementById('result-pga');
const pgaResult = {
    panel: pgaPanel,
    score: pgaPanel.querySelector('.score-display'),
    value: document.getElementById('res-pga-value'),
    reset: document.getElementById('reset-pga'),
    message: document.getElementById('pga-msg')
};

const toastContainer = document.getElementById('toast-container');
const invalidInputs = new Set();
const subnoteFields = new WeakMap();
const pgaFields = new WeakMap();

let subnoteTemplate;
let pgaCourseTemplate;
let toastTemplate;
let goalRows;
let displayedProgress;

function animateArrival(element, distance = 8) {
    runningAnimations.get(element)?.cancel();
    if (reducedMotion.matches || !element.animate) return;

    runningAnimations.set(element, element.animate([
        { opacity: 0, transform: `translateY(${distance}px)` },
        { opacity: 1, transform: 'translateY(0)' }
    ], { duration: 300, easing: 'cubic-bezier(.2,.75,.25,1)' }));
}

function switchTab(tab) {
    if (tab === activeTab) return;

    setTabActive(tabs[activeTab], false);
    const next = tabs[tab];
    setTabActive(next, true);
    heroTitle.textContent = next.title;
    heroDescription.textContent = next.description;
    hero.classList.toggle('is-pga', tab === 'pga');
    animateArrival(heroTitle.parentElement);
    // Animate the columns individually so the sticky summary keeps its positioning.
    animateArrival(next.view.querySelector('.editor-panel'));
    animateArrival(next.view.querySelector('.result-panel'), 12);
    activeTab = tab;
}

function setTabActive(tab, selected) {
    tab.button.classList.toggle('active', selected);
    tab.button.setAttribute('aria-pressed', selected);
    tab.view.hidden = !selected;
}

function toggleSubnotes(compId) {
    const component = components[compId];
    const { toggle, label, single, multi, list } = component.subnotes;
    const checked = toggle.checked;
    label.hidden = checked;
    single.hidden = checked;
    multi.hidden = !checked;

    if (checked) {
        if (list.children.length === 0) addSubnote(compId, false);
        updateUnitAverage(component);
        animateArrival(multi, 5);
    }
}

function createTemplate(markup) {
    const template = document.createElement('template');
    template.innerHTML = markup;
    return template.content.firstElementChild;
}

function addSubnote(compId, focus = true) {
    subnoteTemplate ??= createTemplate(`
        <div class="subnote-item">
            <label class="field">
                <span>Peso</span>
                <span class="input-suffix-wrapper">
                    <input type="number" min="0" max="100" inputmode="decimal" class="sub-peso" aria-label="Peso de la subnota en porcentaje">
                    <span class="input-suffix" aria-hidden="true">%</span>
                </span>
            </label>
            <label class="field">
                <span>Nota</span>
                <input type="number" min="0" max="20" inputmode="decimal" class="sub-nota" aria-label="Nota de 0 a 20">
            </label>
            <button type="button" class="btn-remove" onclick="removeSubnote(this)" aria-label="Eliminar subnota" title="Eliminar subnota">
                <svg class="icon" aria-hidden="true"><use href="#icon-trash"></use></svg>
            </button>
        </div>
    `);

    const row = subnoteTemplate.cloneNode(true);
    const weight = row.querySelector('.sub-peso');
    const grade = row.querySelector('.sub-nota');
    const component = components[compId];
    subnoteFields.set(row, { weight, grade, component, acceptedWeight: '' });
    component.subnotes.list.appendChild(row);
    if (focus) {
        weight.focus();
        animateArrival(row, 5);
    }
}

function markInvalid(input) {
    invalidInputs.add(input);
    input.classList.add('input-error');
    input.setAttribute('aria-invalid', 'true');
}

function removeSubnote(button) {
    const row = button.parentElement;
    const { weight, grade, component } = subnoteFields.get(row);
    clearInputError(weight);
    clearInputError(grade);
    row.remove();
    updateUnitAverage(component);
    updateCourseReset();
}

function hasCourseValue(input) {
    if (input.type === 'text') return input.value.trim() !== '';
    return input.type === 'number' && (input.value !== '' || input.validity.badInput);
}

function updateCourseReset(editedField) {
    if (editedField && hasCourseValue(editedField)) {
        courseResetButton.disabled = false;
        return;
    }

    for (const field of courseName.form.elements) {
        if (hasCourseValue(field)) {
            courseResetButton.disabled = false;
            return;
        }
    }

    courseResetButton.disabled = true;
}

function clearInputError(input) {
    if (!invalidInputs.delete(input)) return;
    input.classList.remove('input-error');
    input.removeAttribute('aria-invalid');
}

function clearCourseErrors() {
    for (const input of invalidInputs) {
        clearInputError(input);
    }
}

function readSubnotes({ name, subnotes }, validate = false) {
    const rows = subnotes.list.children;
    let points = 0;
    let weight = 0;
    let totalWeight = 0;
    let hasAnyGrade = false;
    let issue;

    for (const row of rows) {
        const { weight: weightInput, grade: gradeInput } = subnoteFields.get(row);
        const rowWeight = weightInput.valueAsNumber;
        const rowGrade = gradeInput.valueAsNumber;
        const validWeight = rowWeight >= 0 && rowWeight <= 100;
        const validGrade = rowGrade >= 0 && rowGrade <= 20;
        const hasGrade = !Number.isNaN(rowGrade) || gradeInput.validity.badInput;
        const hasWeight = !Number.isNaN(rowWeight) || weightInput.validity.badInput;

        if (hasGrade && !hasWeight) {
            if (validate) markInvalid(weightInput);
            issue ??= 'Falta el peso de una subnota.';
        } else if (hasWeight && !validWeight) {
            if (validate) markInvalid(weightInput);
            issue ??= 'Cada peso debe estar entre 0% y 100%.';
        }

        if (hasGrade && !validGrade) {
            if (validate) markInvalid(gradeInput);
            issue ??= 'Cada nota debe estar entre 0 y 20.';
        }

        if (validWeight) totalWeight += rowWeight;
        if (validGrade) hasAnyGrade = true;
        if (validWeight && validGrade) {
            points += rowGrade * (rowWeight / 100);
            weight += rowWeight;
        }
    }

    const completeWeight = Math.abs(totalWeight - 100) <= 1e-9;
    const averageIssue = issue ?? (completeWeight ? '' : `Los pesos suman ${Number(totalWeight.toFixed(10))}%.`);
    const error = issue && `${name}: ${issue}`;
    return { points, weight, totalWeight, hasAnyGrade, completeWeight, averageIssue, error };
}

function updateSubnoteInput(input, fields) {
    const { component, weight } = fields;
    let summary = readSubnotes(component);

    if (input === weight && !input.validity.badInput) {
        const value = input.valueAsNumber;
        if (value < 0 || value > 100 || summary.totalWeight > 100 + 1e-9) {
            input.value = fields.acceptedWeight;
            summary = readSubnotes(component);
        } else {
            fields.acceptedWeight = input.value;
        }
    }

    updateUnitAverage(component, summary);
}

function updateUnitAverage(component, summary = readSubnotes(component)) {
    const { average, evaluatedWeight, addButton } = component.subnotes;
    const { points, completeWeight, averageIssue } = summary;
    const score = averageIssue ? '—' : points.toFixed(2);
    const label = averageIssue ? `${averageIssue} Los pesos deben sumar 100%.` : '';

    addButton.hidden = completeWeight;
    if (average.textContent !== score) average.textContent = score;
    if (evaluatedWeight.textContent !== label) evaluatedWeight.textContent = label;
}

function readCourse() {
    clearCourseErrors();
    let points = 0;
    let progress = 0;
    let hasAnyGrade = false;
    let error;

    for (const [, component] of courseComponents) {
        const { name, weight, grade, subnotes } = component;

        if (!subnotes?.toggle.checked) {
            const value = grade.valueAsNumber;
            if (Number.isNaN(value)) continue;

            hasAnyGrade = true;
            if (value < 0 || value > 20) {
                markInvalid(grade);
                error ??= `${name}: La nota debe estar entre 0 y 20.`;
            }
            points += value * weight;
            progress += weight * 100;
            continue;
        }

        const unit = readSubnotes(component, true);
        updateUnitAverage(component, unit);
        hasAnyGrade ||= unit.hasAnyGrade;
        error ??= unit.error;
        points += unit.points * weight;
        progress += (unit.weight / 100) * (weight * 100);
    }

    return { points, progress, error: error ?? (hasAnyGrade ? '' : 'Ingresa al menos una nota para calcular.') };
}

function calculateCourse() {
    updateCourseReset();
    updateCourseTitle();
    const { points, progress, error } = readCourse();
    if (error) {
        showToast(error, 'error');
        return;
    }

    const complete = progress >= 100;
    const result = courseResult;
    const approved = complete && points >= NOTA_MINIMA;
    const justApproved = approved && !result.score.classList.contains('is-approved');
    const showGoals = result.goals.hidden && !complete;
    updateScore(result.points, points);
    result.score.classList.toggle('is-approved', approved);
    result.score.classList.toggle('celebrate', justApproved);
    result.goals.hidden = complete;
    result.finalMessage.hidden = !complete;
    updateCourseProgress(progress);

    if (complete) {
        result.finalMessage.classList.toggle('approved', approved);
        result.finalMessage.classList.toggle('failed', !approved);
        result.finalMessage.textContent = approved ? 'Curso aprobado' : 'Curso reprobado';
        showToast(approved ? 'Curso completado. ¡Aprobaste!' : 'Curso completado. No te alcanzó.',
            approved ? 'success' : 'error');
    } else if (renderCourseGoals(points, progress)) {
        showToast('Calculado. Aún puedes aprobar.', 'success');
    } else {
        showToast('Matemáticamente difícil. Revisa metas.', 'error');
    }

    if (showGoals) animateArrival(result.goals);
    revealResult(result);
}

function renderCourseGoals(points, progress) {
    if (!goalRows) {
        const fragment = document.createDocumentFragment();
        goalRows = courseGoals.map(goal => {
            const row = document.createElement('div');
            const term = document.createElement('dt');
            const answer = document.createElement('dd');
            term.textContent = goal;
            row.append(term, answer);
            fragment.appendChild(row);
            return { goal, answer };
        });
        courseResult.goalList.appendChild(fragment);
    }

    const remaining = (100 - progress) / 100;
    let possible = false;
    for (const { goal, answer } of goalRows) {
        const needed = (goal - points) / remaining;
        let status;
        let label;

        if (needed <= 0) {
            possible = true;
            if (answer.className !== 'status-ok') {
                answer.className = 'status-ok';
                answer.replaceChildren(createTemplate(
                    '<svg class="icon" role="img" aria-label="Meta alcanzada"><title>Meta alcanzada</title><use href="#icon-check"></use></svg>'
                ));
            }
            continue;
        } else if (needed > 20) {
            status = 'status-bad';
            label = '>20';
        } else {
            status = 'status-val';
            label = needed.toFixed(2);
        }

        if (status !== 'status-bad') possible = true;
        if (answer.className !== status) answer.className = status;
        if (answer.textContent !== label) answer.textContent = label;
    }

    return possible;
}

function updateCourseProgress(progress) {
    if (displayedProgress === progress) return;
    displayedProgress = progress;

    const { progressBar, progressFill, progressLabel } = courseResult;
    const label = progress === 0 ? '0%' : `${progress.toFixed(1)}%`;
    const bounded = Math.min(progress, 100);
    progressLabel.textContent = label;
    progressBar.setAttribute('aria-valuenow', bounded.toFixed(1));
    progressBar.setAttribute('aria-valuetext', label);
    progressFill.style.width = `${bounded}%`;
    progressFill.classList.toggle('complete', progress >= 100);
}

function revealResult({ panel, score }) {
    const { top, bottom } = score.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
        panel.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
}

function updateScore(element, points) {
    const label = points.toFixed(2);
    if (element.textContent === label) return;

    element.textContent = label;
    animateArrival(element);
}

function setupStickySummary(column) {
    const anchor = column.querySelector('.summary-anchor');
    const stack = column.querySelector('.summary-stack');
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            const passed = entry.boundingClientRect.width > 0 &&
                !entry.isIntersecting && entry.boundingClientRect.bottom <= 0;
            stack.classList.toggle('is-pinned', passed);
        }, { root: document }).observe(anchor);
    }

    function updateSummaryFit() {
        if (getComputedStyle(anchor).display === 'none') {
            stack.classList.remove('is-pinned', 'is-too-tall');
            return;
        }

        const inset = parseFloat(getComputedStyle(stack).top) || 0;
        const availableHeight = document.documentElement.clientHeight - inset * 2;
        stack.classList.toggle('is-too-tall', stack.offsetHeight > availableHeight);
    }

    if ('ResizeObserver' in window) {
        new ResizeObserver(updateSummaryFit).observe(stack);
    } else {
        updateSummaryFit();
    }
    window.addEventListener('resize', updateSummaryFit);
}

function updateCourseTitle() {
    courseResult.title.textContent = courseName.value.trim() || 'Resumen del curso';
}

function resetCourse() {
    clearCourseErrors();
    courseName.value = '';

    for (const [id, component] of courseComponents) {
        const { grade, subnotes } = component;
        grade.value = '';
        if (subnotes) {
            subnotes.toggle.checked = false;
            toggleSubnotes(id);
            subnotes.list.replaceChildren();
            updateUnitAverage(component);
        }
    }

    const result = courseResult;
    updateCourseTitle();
    result.points.textContent = '—';
    runningAnimations.get(result.points)?.cancel();
    result.score.classList.remove('is-approved', 'celebrate');
    result.goals.hidden = true;
    result.finalMessage.hidden = true;
    courseResetButton.disabled = true;
    updateCourseProgress(0);
    courseName.focus();
    showToast('Calculadora de curso reiniciada', 'success');
}

function addPgaCourse(focus = false) {
    pgaCourseTemplate ??= createTemplate(`
        <div class="pga-row">
            <label class="field">
                <span>Nombre <span class="optional">(opcional)</span></span>
                <input type="text" class="pga-nombre">
            </label>
            <label class="field">
                <span>Nota final</span>
                <input type="number" min="0" max="20" inputmode="decimal" class="pga-nota">
            </label>
            <label class="field">
                <span>Créditos</span>
                <input type="number" min="1" inputmode="numeric" class="pga-creditos">
            </label>
            <button type="button" class="btn-remove" onclick="this.parentElement.remove()" aria-label="Eliminar curso" title="Eliminar curso">
                <svg class="icon" aria-hidden="true"><use href="#icon-trash"></use></svg>
            </button>
        </div>
    `);

    const row = pgaCourseTemplate.cloneNode(true);
    pgaFields.set(row, {
        grade: row.querySelector('.pga-nota'),
        credits: row.querySelector('.pga-creditos')
    });
    pgaList.appendChild(row);
    if (focus) {
        row.querySelector('.pga-nombre').focus();
        animateArrival(row, 5);
    }
}

function calculatePga() {
    const rows = pgaList.children;
    if (rows.length === 0) {
        showToast('Por favor añade al menos un curso.', 'error');
        return;
    }

    let totalPoints = 0;
    let totalCredits = 0;
    for (const row of rows) {
        const { grade, credits } = pgaFields.get(row);
        const gradeValue = grade.valueAsNumber;
        const creditValue = parseInt(credits.value, 10);

        if (!Number.isNaN(gradeValue) && creditValue > 0) {
            totalPoints += gradeValue * creditValue;
            totalCredits += creditValue;
        }
    }

    if (totalCredits === 0) {
        showToast('No se ingresaron créditos válidos.', 'error');
        return;
    }

    const pga = totalPoints / totalCredits;
    const result = pgaResult;
    updateScore(result.value, pga);
    result.reset.hidden = false;
    result.message.hidden = false;

    if (pga < NOTA_MINIMA) {
        result.message.textContent = 'Tu promedio está por debajo de 10.5.';
    } else if (pga >= NOTA_MINIMA && pga < 15) {
        result.message.textContent = 'Tu promedio alcanza el mínimo de 10.5.';
    } else {
        result.message.textContent = 'Buen resultado. Tu promedio es de 15 o más.';
    }

    showToast('Tu PGA ha sido calculado.', 'success');
    revealResult(result);
}

function resetPga() {
    runningAnimations.get(pgaResult.value)?.cancel();
    pgaResult.value.textContent = '—';
    pgaResult.message.hidden = true;
    pgaResult.reset.hidden = true;
    pgaList.replaceChildren();
    addPgaCourse(true);
    showToast('Calculadora de PGA reiniciada', 'success');
}

function showToast(message, type = 'success') {
    toastTemplate ??= createTemplate(`
        <div class="toast success">
            <svg class="icon" aria-hidden="true"><use href="#icon-check"></use></svg>
            <span></span>
        </div>
    `);

    const toast = toastTemplate.cloneNode(true);
    if (type !== 'success') {
        toast.className = `toast ${type}`;
        toast.firstElementChild.firstElementChild.setAttribute('href', '#icon-alert');
    }
    toast.lastElementChild.textContent = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.4s ease forwards';
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

tabs.curso.view.addEventListener('input', ({ target }) => {
    if (target.type === 'number') {
        const row = target.closest('.subnote-item');
        if (row) updateSubnoteInput(target, subnoteFields.get(row));
    }
    clearInputError(target);
    if (target.type === 'text' || target.type === 'number') {
        updateCourseReset(target);
    }
}, { capture: true });
courseName.addEventListener('input', updateCourseTitle);
window.addEventListener('pageshow', () => {
    updateCourseReset();
    updateCourseTitle();
});
updateCourseReset();
document.querySelectorAll('.summary-column').forEach(setupStickySummary);
addPgaCourse();
