import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import {
  faHome, faBriefcase, faGears, faTools, faEnvelope,
  faComments, faCube, faPalette, faHammer, faChair, faTruck,
  faTree, faBurn, faShoppingCart, faBars, faTimes,
  faArrowLeft, faArrowRight, faRulerCombined,
  faMinus, faPlus, faTrash, faPaperPlane,
  faSpinner, faCheckCircle, faInfoCircle, faSearch,
  faCheck, faTimesCircle, faExclamationTriangle, faHandPointer,
  faSignOutAlt, faLock, faUser, faClipboardList, faUserShield,
  faChevronDown, faChevronUp,
  faMousePointer, faFont, faSquare, faCircle,
  faUndo, faRedo, faDownload, faSave, faFolderOpen,
  faCopy, faClone, faStar, faArrowUp, faArrowDown, faPencilRuler,
  faMobileAlt, faTabletAlt, faDesktop, faMap,
  faChartBar, faPhone, faLightbulb, faClock,
  faSeedling, faRocket,
  faXmark, faArrowsRotate, faUpDownLeftRight, faWandMagicSparkles,
  faFan, faWarehouse, faSun, faDroplet, faBorderAll, faBorderNone, faPrint,
  faBoxOpen, faFilePdf, faPlay, faPause, faKitchenSet, faTrophy,
  faEye, faEyeSlash, faDumpster, faFireBurner, faToilet,
  faCubes, faSnowflake, faPenNib, faTag,
  faChevronLeft, faChevronRight, faPen, faCircleCheck, faCircleInfo, faLocationDot, faTriangleExclamation,
  faShareNodes, faLayerGroup, faScaleBalanced, faLink, faForwardStep, faExpand, faBookOpen, faRuler, faImages,
  faFileInvoice, faGaugeHigh, faEnvelopeOpenText, faChartColumn,
  faFilter, faTableList, faAddressBook, faFileExport, faUsers, faBan,
  faHeading, faImage, faAlignLeft, faQuoteLeft, faTableColumns, faGripVertical, faEllipsis,
  faShapes, faSwatchbook, faScroll, faTags, faSliders, faCartShopping,
  faGift, faHeart, faUpload, faCalendarDays, faBolt, faDove,
  faDoorOpen, faWindowMaximize, faStairs,
} from '@fortawesome/free-solid-svg-icons'
import { faFacebookF, faInstagram, faYoutube, faGoogle } from '@fortawesome/free-brands-svg-icons'

const iconMap: Record<string, IconProp> = {
  faHome, faBriefcase, faGears, faTools, faEnvelope,
  faComments, faCube, faPalette, faHammer, faChair, faTruck,
  faTree, faBurn, faShoppingCart, faBars, faTimes,
  faArrowLeft, faArrowRight, faRulerCombined,
  faMinus, faPlus, faTrash, faPaperPlane,
  faSpinner, faCheckCircle, faInfoCircle, faSearch,
  faCheck, faTimesCircle, faExclamationTriangle, faHandPointer,
  faFacebookF, faInstagram, faYoutube, faGoogle,
  faSignOutAlt, faLock, faUser, faClipboardList, faUserShield,
  faChevronDown, faChevronUp,
  faMousePointer, faFont, faSquare, faCircle,
  faUndo, faRedo, faDownload, faSave, faFolderOpen,
  faCopy, faClone, faStar, faArrowUp, faArrowDown, faPencilRuler,
  faMobileAlt, faTabletAlt, faDesktop, faMap,
  faChartBar, faPhone, faLightbulb, faClock,
  faSeedling, faRocket,
  faXmark, faArrowsRotate, faUpDownLeftRight, faWandMagicSparkles,
  faFan, faWarehouse, faSun, faDroplet, faBorderAll, faBorderNone, faPrint,
  faBoxOpen, faFilePdf, faPlay, faPause, faKitchenSet, faTrophy,
  faEye, faEyeSlash, faDumpster, faFireBurner, faToilet,
  faCubes, faSnowflake, faPenNib, faTag,
  faChevronLeft, faChevronRight, faPen, faCircleCheck, faCircleInfo, faLocationDot, faTriangleExclamation,
  faShareNodes, faLayerGroup, faScaleBalanced, faLink, faForwardStep, faExpand, faBookOpen, faRuler, faImages,
  faFileInvoice, faGaugeHigh, faEnvelopeOpenText, faChartColumn,
  faFilter, faTableList, faAddressBook, faFileExport, faUsers, faBan,
  faHeading, faImage, faAlignLeft, faQuoteLeft, faTableColumns, faGripVertical, faEllipsis,
  faShapes, faSwatchbook, faScroll, faTags, faSliders, faCartShopping,
  faGift, faHeart, faUpload, faCalendarDays, faBolt, faDove,
  faDoorOpen, faWindowMaximize, faStairs,
}

interface IconProps {
  name: string
  className?: string
  spin?: boolean
}

export default function Icon({ name, className, spin }: IconProps) {
  const icon = iconMap[name]
  if (!icon) return null
  return <FontAwesomeIcon icon={icon} className={className} spin={spin} />
}
