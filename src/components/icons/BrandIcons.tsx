// Bo logo SVG chinh thuc dung chung cho PlanFlow (useId de tach rieng ID gradient/clipPath, tranh xung dot mau)
import { useId } from "react";

interface IconProps {
  size?: number;
  className?: string;
}

// Logo AI theo yeu cau nguoi dung (Augment Code)
export function AugmentAiLogo({ size = 18, className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M78.844 464.762c-8.453 0-15.573-1.451-21.359-4.339-5.77-2.888-10.144-7.289-13.076-13.095s-4.436-12.912-4.436-21.255v-86.028c0-10.605-2.125-18.321-6.329-23.135-4.234-4.798-11.742-7.334-22.507-7.579-3.35 0-6.034-1.253-8.066-3.804C1.008 303.005 0 300.087 0 296.832c0-3.53 1.008-6.448 3.071-8.725 2.048-2.277 4.762-3.53 8.066-3.774 10.765-.26 18.273-2.781 22.507-7.579s6.329-12.392 6.329-22.752v-86.028c0-12.637 3.35-22.249 10.005-28.804 6.654-6.555 16.287-9.856 28.866-9.856H181.5c3.862 0 7.042 1.146 9.617 3.408 2.559 2.277 3.862 5.195 3.862 8.694 0 3.301-1.086 6.128-3.257 8.542s-5.057 3.622-8.671 3.622H87.732c-5.413 0-9.508 1.39-12.316 4.171-2.823 2.781-4.234 7.075-4.234 12.912v86.425c0 7.579-1.551 14.455-4.623 20.644-3.07 6.204-7.181 11.063-12.316 14.623-5.134 3.53-11.137 5.302-18.07 5.302v-1.528c6.933 0 12.936 1.773 18.07 5.303 5.135 3.529 9.245 8.404 12.316 14.623 3.072 6.188 4.623 13.064 4.623 20.643v86.808c0 5.837 1.411 10.115 4.234 12.911 2.823 2.812 6.934 4.172 12.316 4.172h95.318c3.583 0 6.468 1.207 8.671 3.606 2.202 2.414 3.257 5.257 3.257 8.542s-1.272 6.097-3.862 8.511c-2.575 2.414-5.771 3.606-9.617 3.606H78.844zm251.657.006c-3.862 0-7.042-1.207-9.617-3.606-2.575-2.414-3.863-5.256-3.863-8.511s1.086-6.128 3.258-8.542 5.057-3.606 8.671-3.606h95.317c5.414 0 9.509-1.36 12.316-4.171 2.823-2.781 4.235-7.075 4.235-12.912v-86.808c0-7.579 1.551-14.455 4.622-20.643 3.071-6.204 7.182-11.063 12.316-14.623 5.134-3.53 11.137-5.303 18.071-5.303v1.528c-6.934 0-12.937-1.772-18.071-5.302s-9.245-8.404-12.316-14.623c-3.071-6.189-4.622-13.065-4.622-20.644v-86.425c0-5.807-1.412-10.1-4.235-12.912-2.823-2.781-6.933-4.171-12.316-4.171H328.95c-3.583 0-6.469-1.208-8.671-3.622-2.172-2.384-3.258-5.241-3.258-8.542 0-3.529 1.272-6.417 3.863-8.694 2.559-2.277 5.755-3.407 9.617-3.407h102.654c12.58 0 22.181 3.3 28.867 9.855 6.685 6.556 10.005 16.167 10.005 28.804v86.028c0 10.36 2.125 17.969 6.328 22.752 4.235 4.798 11.742 7.334 22.507 7.579 3.351.244 6.034 1.497 8.066 3.774 2.063 2.277 3.071 5.195 3.071 8.725 0 3.301-1.008 6.189-3.071 8.695-2.032 2.521-4.762 3.804-8.066 3.804-10.765.245-18.257 2.781-22.507 7.579-4.234 4.798-6.328 12.5-6.328 23.135v86.028c0 8.358-1.474 15.418-4.437 21.255s-7.305 10.176-13.076 13.095c-5.785 2.888-12.905 4.339-21.359 4.339H330.501z" />
      <path d="M356.885 329.738c18.691 0 33.846-14.929 33.846-33.342s-15.155-33.341-33.846-33.341-33.846 14.929-33.846 33.341c0 18.413 15.155 33.342 33.846 33.342m-189.58 0c18.691 0 33.846-14.929 33.846-33.342s-15.155-33.341-33.846-33.341-33.846 14.929-33.846 33.341c0 18.413 15.155 33.342 33.846 33.342m77.172-296.892-2.59 68.135q0 5.73-10.983 5.73-10.982 0-10.982-5.73c-.651-16.976-1.178-30.148-1.613-39.484-.217-9.55-.434-16.35-.651-20.384s-.326-6.479-.326-7.32v-1.268c0-4.874 4.529-7.319 13.572-7.319 9.044 0 13.573 2.552 13.573 7.64m54.941 0-2.59 68.135q0 5.73-10.982 5.73t-10.982-5.73c-.652-16.976-1.179-30.148-1.613-39.484-.218-9.55-.435-16.35-.652-20.384s-.326-6.479-.326-7.32v-1.268c0-4.874 4.53-7.319 13.573-7.319s13.572 2.552 13.572 7.64" />
    </svg>
  );
}

export function GoogleMeetLogo({ size = 20, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 622 512" preserveAspectRatio="xMidYMid meet" fill="none" className={className} aria-hidden="true">
      <g clipPath={`url(#meet_${uid})`}>
        <path d="M351.419 255.568L411.978 324.79L493.418 376.827L507.584 256.005L493.418 137.908L410.418 183.621L351.419 255.568Z" fill="#00832D" />
        <path d="M0.00283051 365.583V468.541C0.00283051 492.049 19.0851 511.136 42.5983 511.136H145.556L166.876 433.344L145.556 365.583L74.9198 344.263L0.00283051 365.583Z" fill="#0066DA" />
        <path d="M145.556 -7.62939e-06L0.00283051 145.554L74.9247 166.822L145.556 145.554L166.488 78.7145L145.556 -7.62939e-06Z" fill="#E94235" />
        <path d="M0.00526047 365.629H145.556V145.551H0.00526047V365.629Z" fill="#2684FC" />
        <path d="M586.398 61.6293L493.416 137.91V376.827L586.782 453.404C600.758 464.352 621.204 454.374 621.204 436.607V78.0861C621.204 60.1224 600.271 50.193 586.396 61.6317" fill="#00AC47" />
        <path d="M351.419 255.568V365.583H145.556V511.136H450.825C474.338 511.136 493.418 492.049 493.418 468.541V376.827L351.419 255.568Z" fill="#00AC47" />
        <path d="M450.825 -7.62939e-06H145.556V145.554H351.419V255.568L493.42 137.905V42.5979C493.42 19.0847 474.338 0.00241891 450.825 0.00241891" fill="#FFBA00" />
      </g>
      <defs>
        <clipPath id={`meet_${uid}`}><rect width="621.2" height="512" fill="white" /></clipPath>
      </defs>
    </svg>
  );
}

export function ZoomLogo({ size = 20, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`zoom_${uid}`} x1="23.666%" x2="76.334%" y1="95.6118%" y2="4.3882%">
          <stop offset=".00006%" stopColor="#0845BF" />
          <stop offset="19.11%" stopColor="#0950DE" />
          <stop offset="38.23%" stopColor="#0B59F6" />
          <stop offset="50%" stopColor="#0B5CFF" />
          <stop offset="67.32%" stopColor="#0E5EFE" />
          <stop offset="77.74%" stopColor="#1665FC" />
          <stop offset="86.33%" stopColor="#246FF9" />
          <stop offset="93.88%" stopColor="#387FF4" />
          <stop offset="100%" stopColor="#4F90EE" />
        </linearGradient>
      </defs>
      <path fill={`url(#zoom_${uid})`} d="M256 128c0 13.568-1.024 27.136-3.328 40.192-6.912 43.264-41.216 77.568-84.48 84.48C155.136 254.976 141.568 256 128 256c-13.568 0-27.136-1.024-40.192-3.328-43.264-6.912-77.568-41.216-84.48-84.48C1.024 155.136 0 141.568 0 128c0-13.568 1.024-27.136 3.328-40.192 6.912-43.264 41.216-77.568 84.48-84.48C100.864 1.024 114.432 0 128 0c13.568 0 27.136 1.024 40.192 3.328 43.264 6.912 77.568 41.216 84.48 84.48C254.976 100.864 256 114.432 256 128Z" />
      <path fill="#FFF" d="M204.032 207.872H75.008c-8.448 0-16.64-4.608-20.48-12.032-4.608-8.704-2.816-19.2 4.096-26.112l89.856-89.856H83.968c-17.664 0-32-14.336-32-32h118.784c8.448 0 16.64 4.608 20.48 12.032 4.608 8.704 2.816 19.2-4.096 26.112l-89.6 90.112h74.496c17.664 0 32 14.08 32 31.744Z" />
    </svg>
  );
}

export function DiscordLogo({ size = 20, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 199" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true">
      <path d="M216.856 16.597A208.502 208.502 0 0 0 164.042 0c-2.275 4.113-4.933 9.645-6.766 14.046-19.692-2.961-39.203-2.961-58.533 0-1.832-4.4-4.55-9.933-6.846-14.046a207.809 207.809 0 0 0-52.855 16.638C5.618 67.147-3.443 116.4 1.087 164.956c22.169 16.555 43.653 26.612 64.775 33.193A161.094 161.094 0 0 0 79.735 175.3a136.413 136.413 0 0 1-21.846-10.632 108.636 108.636 0 0 0 5.356-4.237c42.122 19.702 87.89 19.702 129.51 0a131.66 131.66 0 0 0 5.355 4.237 136.07 136.07 0 0 1-21.886 10.653c4.006 8.02 8.638 15.67 13.873 22.848 21.142-6.58 42.646-16.637 64.815-33.213 5.316-56.288-9.08-105.09-38.056-148.36ZM85.474 135.095c-12.645 0-23.015-11.805-23.015-26.18s10.149-26.2 23.015-26.2c12.867 0 23.236 11.804 23.015 26.2.02 14.375-10.148 26.18-23.015 26.18Zm85.051 0c-12.645 0-23.014-11.805-23.014-26.18s10.148-26.2 23.014-26.2c12.867 0 23.236 11.804 23.015 26.2 0 14.375-10.148 26.18-23.015 26.18Z" fill="#5865F2" />
    </svg>
  );
}

export function MicrosoftWordLogo({ size = 18, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 486 500" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`wa_${uid}`} cx="-689.34" cy="753.93" r="13.89" fx="-689.34" fy="753.93" gradientTransform="matrix(47.56 0 0 -20.15 33260.63 15691.18)" gradientUnits="userSpaceOnUse"><stop offset=".18" stopColor="#1657f4" /><stop offset=".57" stopColor="#0036c4" /></radialGradient>
        <radialGradient id={`wc_${uid}`} cx="-730.97" cy="806.4" r="13.89" fx="-730.97" fy="806.4" gradientTransform="matrix(-20.22495 21.28288 52.40647 49.82267 -56559.12 -24498.36)" gradientUnits="userSpaceOnUse"><stop offset=".14" stopColor="#d471ff" /><stop offset=".83" stopColor="#509df5" stopOpacity="0" /></radialGradient>
        <radialGradient id={`wd_${uid}`} cx="-682.21" cy="801.86" r="13.89" fx="-682.21" fy="801.86" gradientTransform="matrix(0 18.62 101.62 0 -81063.08 13022.32)" gradientUnits="userSpaceOnUse"><stop offset=".28" stopColor="#4f006f" stopOpacity="0" /><stop offset="1" stopColor="#4f006f" /></radialGradient>
        <radialGradient id={`wf_${uid}`} cx="-749.58" cy="798.74" r="13.89" fx="-749.58" fy="798.74" gradientTransform="matrix(-28.7167 6.70901 16.06567 68.78884 -33867.69 -49911.37)" gradientUnits="userSpaceOnUse"><stop offset=".06" stopColor="#e4a7fe" /><stop offset=".54" stopColor="#e4a7fe" stopOpacity="0" /></radialGradient>
        <radialGradient id={`wg_${uid}`} cx="-675.64" cy="797.48" r="13.89" fx="-675.64" fy="797.48" gradientTransform="matrix(15.99196 15.99755 15.99476 -15.99476 -1949 23805.98)" gradientUnits="userSpaceOnUse"><stop offset=".08" stopColor="#367af2" /><stop offset=".87" stopColor="#001a8f" /></radialGradient>
        <radialGradient id={`wh_${uid}`} cx="-657.62" cy="854.65" r="13.89" fx="-657.62" fy="854.65" gradientTransform="matrix(0 11.2 12.76 0 -10796.09 7734.8)" gradientUnits="userSpaceOnUse"><stop offset=".59" stopColor="#2763e5" stopOpacity="0" /><stop offset=".97" stopColor="#58aafe" /></radialGradient>
        <linearGradient id={`wb_${uid}`} x1="69.43" x2="388.45" y1="238.11" y2="238.11" gradientTransform="matrix(1 0 0 -1 0 502)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#66c0ff" /><stop offset=".26" stopColor="#0094f0" /></linearGradient>
        <linearGradient id={`we_${uid}`} x1="69.48" x2="485.94" y1="380.04" y2="373.16" gradientTransform="matrix(1 0 0 -1 0 502)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#9deaff" /><stop offset=".2" stopColor="#3bd5ff" /></linearGradient>
      </defs>
      <path d="m69.43 376.25 194.4-237.36L486 293.13v158.26c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31-37.31-83.31-83.33v-40.42Z" fill={`url(#wa_${uid})`} />
      <path d="M69.43 208.87c0-34.52 27.98-62.5 62.49-62.5h283.11L486 111.11v173.61c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31 37.31-83.31 83.33v-207.8Z" fill={`url(#wb_${uid})`} />
      <path d="M69.43 208.87c0-34.52 27.98-62.5 62.49-62.5h283.11L486 111.11v173.61c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31 37.31-83.31 83.33v-207.8Z" fill={`url(#wc_${uid})`} fillOpacity=".6" />
      <path d="M69.43 208.87c0-34.52 27.98-62.5 62.49-62.5h283.11L486 111.11v173.61c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31 37.31-83.31 83.33v-207.8Z" fill={`url(#wd_${uid})`} fillOpacity=".1" />
      <path d="M69.43 83.33C69.43 37.31 106.73 0 152.74 0H437.4C464.24 0 486 21.76 486 48.61v69.44c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31 37.31-83.31 83.33V83.33Z" fill={`url(#we_${uid})`} />
      <path d="M69.43 83.33C69.43 37.31 106.73 0 152.74 0H437.4C464.24 0 486 21.76 486 48.61v69.44c0 26.85-21.76 48.61-48.6 48.61H152.74c-46.01 0-83.31 37.31-83.31 83.33V83.33Z" fill={`url(#wf_${uid})`} fillOpacity=".8" />
      <rect width="222.17" height="222.22" y="236.11" rx="45.13" ry="45.13" fill={`url(#wg_${uid})`} />
      <rect width="222.17" height="222.22" y="236.11" rx="45.13" ry="45.13" fill={`url(#wh_${uid})`} fillOpacity=".65" />
      <path d="M187.26 283.73 159.92 410.7l-32.69.02-16.14-76.19-16.9 76.19h-33L34.91 283.75h26.95l16.21 83.79 16.11-83.79h33.04l16.87 83.79 15.82-83.79 27.34-.02Z" fill="#fff" />
    </svg>
  );
}

export function MicrosoftEdgeLogo({ size = 18, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`eb_${uid}`} cx="161.8" cy="68.9" r="95.4" gradientTransform="matrix(1 0 0 -.95 0 248.8)" gradientUnits="userSpaceOnUse"><stop offset=".7" stopOpacity="0" /><stop offset=".9" stopOpacity=".5" /><stop offset="1" /></radialGradient>
        <radialGradient id={`ed_${uid}`} cx="-340.3" cy="63" r="143.2" gradientTransform="matrix(.15 -.99 -.8 -.12 176.6 -125.4)" gradientUnits="userSpaceOnUse"><stop offset=".8" stopOpacity="0" /><stop offset=".9" stopOpacity=".5" /><stop offset="1" /></radialGradient>
        <radialGradient id={`ee_${uid}`} cx="113.4" cy="570.2" r="202.4" gradientTransform="matrix(-.04 1 2.13 .08 -1179.5 -106.7)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#35c1f1" /><stop offset=".1" stopColor="#34c1ed" /><stop offset=".2" stopColor="#2fc2df" /><stop offset=".3" stopColor="#2bc3d2" /><stop offset=".7" stopColor="#36c752" /></radialGradient>
        <radialGradient id={`ef_${uid}`} cx="376.5" cy="568" r="97.3" gradientTransform="matrix(.28 .96 .78 -.23 -303.8 -148.5)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#66eb6e" /><stop offset="1" stopColor="#66eb6e" stopOpacity="0" /></radialGradient>
        <linearGradient id={`ea_${uid}`} x1="63.3" x2="241.7" y1="84" y2="84" gradientTransform="matrix(1 0 0 -1 0 266)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#0c59a4" /><stop offset="1" stopColor="#114a8b" /></linearGradient>
        <linearGradient id={`ec_${uid}`} x1="157.3" x2="46" y1="161.4" y2="40.1" gradientTransform="matrix(1 0 0 -1 0 266)" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#1b9de2" /><stop offset=".2" stopColor="#1595df" /><stop offset=".7" stopColor="#0680d7" /><stop offset="1" stopColor="#0078d4" /></linearGradient>
      </defs>
      <path fill={`url(#ea_${uid})`} d="M235.7 195.5a93.7 93.7 0 0 1-10.6 4.7 101.9 101.9 0 0 1-35.9 6.4c-47.3 0-88.5-32.5-88.5-74.3a31.5 31.5 0 0 1 16.4-27.3c-42.8 1.8-53.8 46.4-53.8 72.5 0 74 68.1 81.4 82.8 81.4 7.9 0 19.8-2.3 27-4.6l1.3-.4a128.3 128.3 0 0 0 66.6-52.8 4 4 0 0 0-5.3-5.6Z" transform="translate(-4.6 -5)" />
      <path fill={`url(#eb_${uid})`} d="M235.7 195.5a93.7 93.7 0 0 1-10.6 4.7 101.9 101.9 0 0 1-35.9 6.4c-47.3 0-88.5-32.5-88.5-74.3a31.5 31.5 0 0 1 16.4-27.3c-42.8 1.8-53.8 46.4-53.8 72.5 0 74 68.1 81.4 82.8 81.4 7.9 0 19.8-2.3 27-4.6l1.3-.4a128.3 128.3 0 0 0 66.6-52.8 4 4 0 0 0-5.3-5.6Z" opacity=".35" transform="translate(-4.6 -5)" />
      <path fill={`url(#ec_${uid})`} d="M110.3 246.3A79.2 79.2 0 0 1 87.6 225a80.7 80.7 0 0 1 29.5-120c3.2-1.5 8.5-4.1 15.6-4a32.4 32.4 0 0 1 25.7 13 31.9 31.9 0 0 1 6.3 18.7c0-.2 24.5-79.6-80-79.6-43.9 0-80 41.6-80 78.2a130.2 130.2 0 0 0 12.1 56 128 128 0 0 0 156.4 67 75.5 75.5 0 0 1-62.8-8Z" transform="translate(-4.6 -5)" />
      <path fill={`url(#ed_${uid})`} d="M110.3 246.3A79.2 79.2 0 0 1 87.6 225a80.7 80.7 0 0 1 29.5-120c3.2-1.5 8.5-4.1 15.6-4a32.4 32.4 0 0 1 25.7 13 31.9 31.9 0 0 1 6.3 18.7c0-.2 24.5-79.6-80-79.6-43.9 0-80 41.6-80 78.2a130.2 130.2 0 0 0 12.1 56 128 128 0 0 0 156.4 67 75.5 75.5 0 0 1-62.8-8Z" opacity=".41" transform="translate(-4.6 -5)" />
      <path fill={`url(#ee_${uid})`} d="M157 153.8c-.9 1-3.4 2.5-3.4 5.6 0 2.6 1.7 5.2 4.8 7.3 14.3 10 41.4 8.6 41.5 8.6a59.6 59.6 0 0 0 30.3-8.3 61.4 61.4 0 0 0 30.4-52.9c.3-22.4-8-37.3-11.3-43.9C228 28.8 182.3 5 132.6 5a128 128 0 0 0-128 126.2c.5-36.5 36.8-66 80-66 3.5 0 23.5.3 42 10a72.6 72.6 0 0 1 30.9 29.3c6.1 10.6 7.2 24.1 7.2 29.5s-2.7 13.3-7.8 19.9Z" transform="translate(-4.6 -5)" />
      <path fill={`url(#ef_${uid})`} d="M157 153.8c-.9 1-3.4 2.5-3.4 5.6 0 2.6 1.7 5.2 4.8 7.3 14.3 10 41.4 8.6 41.5 8.6a59.6 59.6 0 0 0 30.3-8.3 61.4 61.4 0 0 0 30.4-52.9c.3-22.4-8-37.3-11.3-43.9C228 28.8 182.3 5 132.6 5a128 128 0 0 0-128 126.2c.5-36.5 36.8-66 80-66 3.5 0 23.5.3 42 10a72.6 72.6 0 0 1 30.9 29.3c6.1 10.6 7.2 24.1 7.2 29.5s-2.7 13.3-7.8 19.9Z" transform="translate(-4.6 -5)" />
    </svg>
  );
}

export function MediaFolderLogo({ size = 20, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`fm_${uid}`} x1="2" y1="4" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F7B750" />
          <stop offset="1" stopColor="#E08728" />
        </linearGradient>
      </defs>
      <path d="M2.5 6.8A2.3 2.3 0 0 1 4.8 4.5h4.3l2 2.2h8.1A2.3 2.3 0 0 1 21.5 9v8.5a2.3 2.3 0 0 1-2.3 2.3H4.8a2.3 2.3 0 0 1-2.3-2.3V6.8z" fill={`url(#fm_${uid})`} />
      <path d="M2.5 9.2h19v8.3a2.3 2.3 0 0 1-2.3 2.3H4.8a2.3 2.3 0 0 1-2.3-2.3V9.2z" fill="#FBD17B" fillOpacity=".42" />
      <circle cx="15.5" cy="14.2" r="4.2" fill="#4F93D2" />
      <path d="M14.3 12.2l3.4 2-3.4 2v-4z" fill="#fff" />
      <rect x="5.5" y="13" width="1.6" height="4.2" rx=".8" fill="#C96442" />
      <rect x="8" y="11.6" width="1.6" height="5.6" rx=".8" fill="#C96442" />
    </svg>
  );
}

export function MicColorIcon({ size = 16, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`mc_${uid}`} x1="8" y1="2" x2="16" y2="15" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5B8DEF" />
          <stop offset="1" stopColor="#3B6CD4" />
        </linearGradient>
      </defs>
      <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill={`url(#mc_${uid})`} />
      <path d="M5.5 11.2a6.5 6.5 0 0 0 13 0" stroke="#3B6CD4" strokeWidth="2" strokeLinecap="round" />
      <line x1="12" y1="17.7" x2="12" y2="21.2" stroke="#3B6CD4" strokeWidth="2" strokeLinecap="round" />
      <line x1="8.8" y1="21.2" x2="15.2" y2="21.2" stroke="#3B6CD4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function VideoColorIcon({ size = 16, className }: IconProps) {
  const uid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`vc_${uid}`} x1="2" y1="5" x2="16" y2="19" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E57A57" />
          <stop offset="1" stopColor="#C96442" />
        </linearGradient>
      </defs>
      <rect x="2" y="6" width="14" height="12" rx="3" fill={`url(#vc_${uid})`} />
      <circle cx="6.2" cy="10" r="1.4" fill="#FFE6DD" />
      <path d="M16.8 9.8l4.2-2.7a.9.9 0 0 1 1.4.76v8.28a.9.9 0 0 1-1.4.76l-4.2-2.7V9.8z" fill="#A94E30" />
    </svg>
  );
}
