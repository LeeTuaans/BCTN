import React from 'react'
import { StyleSheet } from 'react-native'
import { theme } from '../../constants/theme'
import ArrowDown from './ArrowDown'
import ArrowLeft from './ArrowLeft'
import ArrowUp from './ArrowUp'
import Call from './Call'
import Camera from './Camera'
import Close from './Close'
import Comment from './Comment'
import Copy from './Copy'
import Delete from './Delete'
import Edit from './Edit'
import Group from './Group'
import Heart from './Heart'
import Home from './Home'
import Image from './Image'
import Location from './Location'
import Lock from './Lock'
import Logout from './Logout'
import Mail from './Mail'
import Menu from './Menu'
import Message from './Message'
import Notification from './Notification'
import Plus from './Plus'
import Search from './Search'
import Send from './Send'
import Share from './Share'
import ThreeDotsHorizontal from './ThreeDotsHorizontal'
import User from './User'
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
  notification: Notification,
  copy: Copy,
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