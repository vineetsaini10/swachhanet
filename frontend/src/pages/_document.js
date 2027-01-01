import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <meta name="description" content="Report waste with a photo, and help the city collect it faster." />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
