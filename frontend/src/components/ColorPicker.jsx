import { useState, useRef, useEffect } from 'react'
import { Palette, X } from 'lucide-react'

// Palette de couleurs prédéfinies
const PRESET_COLORS = [
  // Tons neutres
  '#111827', // gris foncé (défaut)
  '#000000', // noir
  '#FFFFFF', // blanc
  '#1F2937', // gris très foncé
  '#374151', // gris
  '#4B5563', // gris moyen
  '#6B7280', // gris clair
  '#9CA3AF', // gris clair moyen
  '#D1D5DB', // gris très clair
  '#E5E7EB', // gris ultra clair
  
  // Rouges et roses
  '#DC2626', // rouge vif
  '#EF4444', // rouge clair
  '#991B1B', // rouge foncé
  '#DB2777', // rose
  '#EC4899', // rose clair
  '#BE185D', // rose foncé
  
  // Oranges et jaunes
  '#EA580C', // orange
  '#F97316', // orange clair
  '#C2410C', // orange foncé
  '#CA8A04', // jaune/or
  '#EAB308', // jaune
  '#F59E0B', // jaune-orange
  '#A16207', // jaune foncé
  
  // Verts
  '#16A34A', // vert
  '#22C55E', // vert clair
  '#15803D', // vert foncé
  '#059669', // émeraude
  '#10B981', // émeraude clair
  '#047857', // émeraude foncée
  '#84CC16', // vert lime
  '#65A30D', // vert lime foncé
  
  // Bleus
  '#2563EB', // bleu
  '#3B82F6', // bleu clair
  '#1E40AF', // bleu foncé
  '#0891B2', // cyan
  '#06B6D4', // cyan clair
  '#0E7490', // cyan foncé
  '#0284C7', // bleu ciel
  '#0369A1', // bleu ciel foncé
  
  // Violets et indigos
  '#7C3AED', // violet
  '#8B5CF6', // violet clair
  '#6D28D9', // violet foncé
  '#6366F1', // indigo
  '#818CF8', // indigo clair
  '#4F46E5', // indigo foncé
  
  // Marrons
  '#92400E', // marron
  '#B45309', // marron clair
  '#78350F', // marron foncé
  '#A16207', // brun doré
  
  // Autres
  '#0F172A', // bleu marine très foncé
  '#1E293B', // bleu ardoise foncé
  '#334155', // ardoise
  '#64748B', // ardoise moyen
]

function ColorPicker({ value, onChange, label = 'Couleur' }) {
  const [isOpen, setIsOpen] = useState(false)
  const [customColor, setCustomColor] = useState(value || '#111827')
  const dropdownRef = useRef(null)

  // Fermer le dropdown si on clique en dehors
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // Mettre à jour la couleur personnalisée quand la valeur change
  useEffect(() => {
    if (value) {
      setCustomColor(value)
    }
  }, [value])

  const handlePresetClick = (color) => {
    onChange(color)
    setIsOpen(false)
  }

  const handleCustomColorChange = (e) => {
    const newColor = e.target.value
    setCustomColor(newColor)
    onChange(newColor) // Mise à jour en temps réel
  }

  const currentColor = value || '#111827'

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center space-x-2 px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-700 rounded-md bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        title={`${label}: ${currentColor}`}
      >
        <Palette className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        <div
          className="w-6 h-6 rounded border border-gray-300 dark:border-gray-600"
          style={{ backgroundColor: currentColor }}
        />
        {isOpen ? (
          <X className="w-4 h-4 text-gray-600 dark:text-gray-300" />
        ) : null}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg shadow-lg z-50 p-4 max-h-[500px] overflow-y-auto">
          <div className="mb-3">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {label}
            </label>
            
            {/* Color picker HTML5 */}
            <div className="flex items-center space-x-2 mb-3">
              <input
                type="color"
                value={customColor}
                onChange={handleCustomColorChange}
                className="w-12 h-10 rounded cursor-pointer border border-gray-300 dark:border-gray-600"
              />
              <input
                type="text"
                value={customColor}
                onChange={(e) => {
                  const newColor = e.target.value
                  setCustomColor(newColor)
                  // Valider que c'est une couleur hex valide avant d'appliquer
                  if (/^#[0-9A-F]{6}$/i.test(newColor)) {
                    onChange(newColor)
                  }
                }}
                className="flex-1 px-2 py-1 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="#111827"
                pattern="^#[0-9A-F]{6}$"
              />
            </div>

            {/* Palette prédéfinie */}
            <div>
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-2">
                Couleurs prédéfinies
              </label>
              <div className="max-h-64 overflow-y-auto">
                <div className="grid grid-cols-8 gap-2">
                  {PRESET_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => handlePresetClick(color)}
                      className={`w-8 h-8 rounded border-2 transition-all hover:scale-110 ${
                        currentColor === color
                          ? 'border-blue-500 ring-2 ring-blue-300'
                          : 'border-gray-300 dark:border-gray-600'
                      }`}
                      style={{ backgroundColor: color }}
                      title={color}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ColorPicker

