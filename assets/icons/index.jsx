import React from 'react'
import { StyleSheet } from 'react-native'
import { theme } from '../../constants/theme'
import Alert from './Alert'
import ArrowDown from './ArrowDown'
import ArrowLeft from './ArrowLeft'
import ArrowRight from './ArrowRight'
import ArrowUp from './ArrowUp'
import Calendar from './Calendar'
import Call from './Call'
import Camera from './Camera'
import Check from './Check'
import CheckSingle from './CheckSingle'
import Close from './Close'
import Comment from './Comment'
import Copy from './Copy'
import Delete from './Delete'
import Edit from './Edit'
import Eye from './Eye'
import EyeOff from './EyeOff'
import Flag from './Flag'
import Globe from './Globe'
import Group from './Group'
import Heart from './Heart'
import Home from './Home'
import IdCard from './IdCard'
import Image from './Image'
import Info from './Info'
import Lightbulb from './Lightbulb'
import Location from './Location'
import Lock from './Lock'
import Logout from './Logout'
import Mail from './Mail'
import Menu from './Menu'
import Message from './Message'
import Notification from './Notification'
import Pause from './Pause'
import Phone from './Phone'
import Play from './Play'
import Plus from './Plus'
import Save from './Save'
import Search from './Search'
import Send from './Send'
import Share from './Share'
import Sparkles from './Sparkles'
import Target from './Target'
import ThreeDotsHorizontal from './ThreeDotsHorizontal'
import User from './User'
import Users from './Users'
import Video from './Video'

const icons = {
  home: Home,
  mail: Mail,
  arrowLeft: ArrowLeft,
  lock: Lock,
  user: User,
  heart: Heart,
  plus: Plus,
  logout: Logout,
  edit: Edit,
  call: Call,
  camera: Camera,
  location: Location,
  image: Image,
  video: Video,
  delete: Delete,
  threeDotsHorizontal: ThreeDotsHorizontal,
  comment: Comment,
  share: Share,
  send: Send,
  search: Search,
  message: Message,
  group: Group,
  menu: Menu,
  close: Close,
  arrowDown: ArrowDown,
  arrowUp: ArrowUp,
  arrowRight: ArrowRight,
  notification: Notification,
  copy: Copy,
  check: Check,
  checkSingle: CheckSingle,
  eye: Eye,
  eyeOff: EyeOff,
  target: Target,
  sparkles: Sparkles,
  lightbulb: Lightbulb,
  save: Save,
  flag: Flag,
  calendar: Calendar,
  phone: Phone,
  idCard: IdCard,
  info: Info,
  play: Play,
  pause: Pause,
  alert: Alert,
  globe: Globe,
  users: Users,
}

const Icon = ({name,...props}) => {
  const IconComponent = icons[name];
  return (
    <IconComponent
      height = {props.size || 24}
      width = {props.size || 24}
      strokeWidth = {props.strokeWidth || 1.9}
      color = {theme.colors.textLight}
      {...props}
    />
  )
}

export default Icon;

const styles = StyleSheet.create({})