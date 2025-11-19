import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

const Close = (props) => (
  <Svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={props.width} height={props.height} color={props.color} fill="none">
    <Path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085" stroke="#141B34" strokeWidth={props.strokeWidth} stroke-linecap="round" stroke-linejoin="round" />
</Svg>
);
export default Close;

