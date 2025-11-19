import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

const ArrowLeft = (props) => (
  <Svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={props.width} height={props.height} color={props.color} fill="none">
    <Path d="M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18" stroke="currentColor" strokeWidth={props.strokeWidth} stroke-linecap="round" stroke-linejoin="round"></Path>
</Svg>
);
export default ArrowLeft;

