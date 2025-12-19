import Svg, { Path } from 'react-native-svg';

const EyeOff = (props) => (
  <Svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={props.width} height={props.height} color={props.color} fill="none">
    <Path d="M22 8C22 8 18 14 12 14C6 14 2 8 2 8" stroke="currentColor" strokeWidth={props.strokeWidth} strokeLinecap="round"></Path>
    <Path d="M15 13.5L16.5 16" stroke="currentColor" strokeWidth={props.strokeWidth} strokeLinecap="round" strokeLinejoin="round"></Path>
    <Path d="M20 11L22 13" stroke="currentColor" strokeWidth={props.strokeWidth} strokeLinecap="round" strokeLinejoin="round"></Path>
    <Path d="M2 13L4 11" stroke="currentColor" strokeWidth={props.strokeWidth} strokeLinecap="round" strokeLinejoin="round"></Path>
    <Path d="M9 13.5L7.5 16" stroke="currentColor" strokeWidth={props.strokeWidth} strokeLinecap="round" strokeLinejoin="round"></Path>
  </Svg>
);

export default EyeOff;
