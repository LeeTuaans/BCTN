import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

const Notification = (props) => (
  <Svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={props.width} height={props.height} color={props.color} fill="none">
    <Path d="M19 18V9.5C19 5.63401 15.866 2.5 12 2.5C8.13401 2.5 5 5.63401 5 9.5V18" stroke="currentColor" strokeWidth={props.strokeWidth} stroke-linecap="round" stroke-linejoin="round"></Path>
    <Path d="M20.5 18H3.5" stroke="currentColor" strokeWidth={props.strokeWidth} stroke-linecap="round" stroke-linejoin="round"></Path>
    <Path d="M13.5 20C13.5 20.8284 12.8284 21.5 12 21.5M10.5 20C10.5 20.8284 11.1716 21.5 12 21.5M12 21.5V20" stroke="currentColor" strokeWidth={props.strokeWidth} stroke-linejoin="round"></Path>
</Svg>
);
export default Notification;