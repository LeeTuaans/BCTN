import Svg, { Path } from "react-native-svg";

const ArrowRight = (props) => (
  <Svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={props.width}
    height={props.height}
    color={props.color}
    fill="none"
  >
    <Path
      d="M9 6C9 6 15 10.4189 15 12C15 13.5812 9 18 9 18"
      stroke="#141B34"
      strokeWidth={props.strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
export default ArrowRight;
