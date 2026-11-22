/**
 * Vio WhatsApp CRM - Password Visibility Toggle
 * Adds an interactive Eye / Eye-Off toggle icon to password fields.
 */
(function () {
  const EYE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>'
  const EYE_OFF_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>'

  function setupPasswordToggle(input) {
    if (!input || input.dataset.hasVioToggle === 'true') return
    // Only target password inputs (or previously toggled ones)
    if (input.type !== 'password' && !input.dataset.isPasswordField) return
    input.dataset.isPasswordField = 'true'
    input.dataset.hasVioToggle = 'true'

    // Ensure input has right padding so text does not overlap the icon
    input.style.paddingRight = '42px'

    let container = input.parentElement
    if (!container) return

    // If container is not relative, make sure it can position absolute children
    const computedPos = window.getComputedStyle(container).position
    if (computedPos === 'static') {
      container.style.position = 'relative'
    }

    // Create toggle button
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.tabIndex = -1
    btn.setAttribute('aria-label', 'Toggle password visibility')
    btn.className = 'vio-password-toggle-btn'
    btn.innerHTML = EYE_SVG

    // Styling
    btn.style.position = 'absolute'
    btn.style.right = '12px'
    btn.style.background = 'transparent'
    btn.style.border = 'none'
    btn.style.padding = '4px'
    btn.style.margin = '0'
    btn.style.cursor = 'pointer'
    btn.style.display = 'flex'
    btn.style.alignItems = 'center'
    btn.style.justifyContent = 'center'
    btn.style.color = 'currentColor'
    btn.style.opacity = '0.55'
    btn.style.transform = 'translateY(-50%)'
    btn.style.transition = 'opacity 0.15s ease, transform 0.1s ease'
    btn.style.zIndex = '10'

    function updatePosition() {
      if (!input || !container.contains(input)) return
      if (input.offsetHeight > 0) {
        btn.style.top = (input.offsetTop + (input.offsetHeight / 2)) + 'px'
      } else {
        // Fallback for h-11 inputs
        btn.style.bottom = '22px'
        btn.style.top = 'auto'
        btn.style.transform = 'translateY(50%)'
      }
    }

    updatePosition()
    // Update after layout passes
    setTimeout(updatePosition, 50)
    setTimeout(updatePosition, 300)
    window.addEventListener('resize', updatePosition)

    btn.addEventListener('mouseenter', () => {
      btn.style.opacity = '0.95'
    })
    btn.addEventListener('mouseleave', () => {
      btn.style.opacity = '0.55'
    })

    btn.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const isPassword = input.type === 'password'
      input.type = isPassword ? 'text' : 'password'
      btn.innerHTML = isPassword ? EYE_OFF_SVG : EYE_SVG
      btn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password')
      // Maintain cursor position
      try {
        const len = input.value.length
        input.setSelectionRange(len, len)
        input.focus()
      } catch (err) {}
    })

    // Insert button right next to input
    if (input.nextSibling) {
      container.insertBefore(btn, input.nextSibling)
    } else {
      container.appendChild(btn)
    }
  }

  function scanAllPasswordInputs() {
    const inputs = document.querySelectorAll('input[type="password"], input[data-is-password-field="true"]')
    inputs.forEach(setupPasswordToggle)
  }

  // Initial run
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAllPasswordInputs)
  } else {
    scanAllPasswordInputs()
  }

  // Observe dynamically added forms / SPA route transitions
  const observer = new MutationObserver(() => {
    scanAllPasswordInputs()
  })

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['type']
  })
})()
